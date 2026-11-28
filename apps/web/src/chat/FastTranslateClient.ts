import {
  LANGUAGES,
  ProviderUnavailable,
  allTargetLanguagesOf,
  parseMultiTranslations,
  type ChatRequest,
  type ChatStreamEvent,
} from '@simple-ai-translate/protocol'
import { Effect, Option, Schema, Stream } from 'effect'
import { hasCacheEntry, requestWorker } from '../workers/webgpu.ts'
import { makeTextWorkerClient, type SingleWorkerClient } from './LocalLlmClient.ts'

const CACHE_NAME = 'transformers-cache'

const TranslatedEvent = Schema.TaggedStruct('Translated', {
  id: Schema.String,
  text: Schema.String,
})
const decodeTranslatedEvent = Schema.decodeUnknownOption(TranslatedEvent)

export type FastTranslateClient = SingleWorkerClient

export const isFastTranslateInCache = () =>
  hasCacheEntry(CACHE_NAME, (url) => url.includes('opus-mt-') && url.endsWith('.onnx'))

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
        reason: error instanceof Error ? error.message : 'Fast offline translation failed.',
      }),
  }).pipe(
    Effect.map((translated): ReadonlyArray<ChatStreamEvent> => {
      const first = parseMultiTranslations(translated, request.targetLanguage)[0]
      return [
        { _tag: 'Delta', text: translated },
        {
          _tag: 'Done',
          model: 'opus-mt-fast',
          source: 'local',
          speakText: first?.primary ?? translated,
          pronunciation: '',
          speakLanguage: first?.speakLanguage ?? request.targetLanguage,
        },
      ]
    }),
  )
}

export const makeBrowserFastTranslateClient = (): FastTranslateClient =>
  makeTextWorkerClient({
    prefix: 'fast',
    spawn: () => new Worker(new URL('./fastTranslate.worker.ts', import.meta.url), { type: 'module' }),
    checkCache: isFastTranslateInCache,
    notReadyReason: 'Fast offline translator is not downloaded yet.',
    imageReason: 'Fast translator handles text only.',
    run: (activeWorker, nextId, request) =>
      Effect.gen(function* () {
        if (!canCoverTargets(request)) {
          return yield* new ProviderUnavailable({
            reason: 'Selected language requires an offline AI model (in Models) or Chrome built-in AI.',
          })
        }
        const latest = request.messages.at(-1)?.text.trim() ?? ''
        if (latest.length === 0) return yield* new ProviderUnavailable({ reason: 'Empty message.' })
        const events = yield* runFastTranslation(activeWorker, nextId('tr-fast'), request, latest)
        return Stream.fromIterable(events)
      }),
  })
