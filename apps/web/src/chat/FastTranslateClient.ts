import {
  LANGUAGES,
  ProviderUnavailable,
  allTargetLanguagesOf,
  parseMultiTranslations,
  type ChatRequest,
  type ChatStreamEvent,
} from '@simple-ai-translate/protocol'
import { Effect, Option, Schema, Stream } from 'effect'
import {
  isModelMarkedReady,
  makeLazyModelWorker,
  modelReadyKey,
  requestWorker,
  type DownloadProgress,
} from '../workers/webgpu.ts'

const CACHE_NAME = 'transformers-cache'

const TranslatedEvent = Schema.TaggedStruct('Translated', {
  id: Schema.String,
  text: Schema.String,
})
const decodeTranslatedEvent = Schema.decodeUnknownOption(TranslatedEvent)

export interface FastTranslateClient {
  readonly checkCached: () => Promise<boolean>
  readonly download: (onProgress?: (progress: DownloadProgress) => void) => Promise<void>
  readonly remove: () => Promise<void>
  readonly stream: (request: ChatRequest) => Stream.Stream<ChatStreamEvent, ProviderUnavailable>
}

export const isFastTranslateInCache = () => isModelMarkedReady(CACHE_NAME, modelReadyKey('fast-translate'))

const canCoverTargets = (request: ChatRequest): boolean =>
  allTargetLanguagesOf(request).every((code) => code === 'en' || LANGUAGES[code].opusCode !== undefined)

const runFastTranslation = (
  worker: Worker,
  id: string,
  request: ChatRequest,
  latest: string,
): Effect.Effect<ReadonlyArray<ChatStreamEvent>, ProviderUnavailable> => {
  const targets = allTargetLanguagesOf(request).map((code) => ({
    code,
    ...(LANGUAGES[code].opusCode !== undefined ? { opusCode: LANGUAGES[code].opusCode } : {}),
  }))
  return Effect.tryPromise({
    try: () =>
      requestWorker(
        worker,
        id,
        { _tag: 'Translate', id, text: latest, from: request.nativeLanguage, targets },
        (data) => {
          const parsed = decodeTranslatedEvent(data)
          return Option.isSome(parsed) && parsed.value.id === id ? parsed.value.text : undefined
        },
      ),
    catch: (error) =>
      new ProviderUnavailable({
        reason: error instanceof Error ? error.message : 'Offline translation failed.',
      }),
  }).pipe(
    Effect.map((translated): ReadonlyArray<ChatStreamEvent> => {
      const first = parseMultiTranslations(translated, request.targetLanguage)[0]
      return [
        { _tag: 'Delta', text: translated },
        {
          _tag: 'Done',
          model: 'opus-mt',
          speakText: first?.text ?? translated,
          speakLanguage: first?.speakLanguage ?? request.targetLanguage,
        },
      ]
    }),
  )
}

export const makeBrowserFastTranslateClient = (): FastTranslateClient => {
  const handle = makeLazyModelWorker({
    prefix: 'fast',
    spawn: () => new Worker(new URL('./fastTranslate.worker.ts', import.meta.url), { type: 'module' }),
    checkCache: isFastTranslateInCache,
  })
  return {
    checkCached: handle.checkCached,
    download: handle.download,
    remove: handle.remove,
    stream: (request) =>
      Stream.unwrap(
        Effect.gen(function* () {
          if (!(yield* Effect.promise(handle.isReady))) {
            return yield* new ProviderUnavailable({ reason: 'Offline translator is not downloaded yet.' })
          }
          if (!canCoverTargets(request)) {
            return yield* new ProviderUnavailable({ reason: 'Selected language is not supported offline.' })
          }
          const latest = request.messages.at(-1)?.text.trim() ?? ''
          if (latest.length === 0) return yield* new ProviderUnavailable({ reason: 'Empty message.' })
          const activeWorker = yield* Effect.try({
            try: handle.ensureWorker,
            catch: () => new ProviderUnavailable({ reason: 'Web Workers are unavailable in this browser.' }),
          })
          const events = yield* runFastTranslation(activeWorker, handle.nextId('tr-fast'), request, latest)
          return Stream.fromIterable(events)
        }),
      ),
  }
}
