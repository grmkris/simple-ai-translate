import {
  ProviderUnavailable,
  buildTranslatorSystemPrompt,
  type ChatError,
  type ChatRequest,
  type ChatStreamEvent,
  type LanguageCode,
} from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Queue, Schema, Stream } from 'effect'
import { browserTranslatorApi, streamWithBrowserTranslator, type BrowserTranslatorApi } from './BrowserTranslatorApi.ts'
import { makeBrowserFastTranslateClient, type FastTranslateClient } from './FastTranslateClient.ts'
import { makeBrowserLocalLlmClient, type LocalLlmClient } from './LocalLlmClient.ts'
import {
  browserPromptApi,
  checkPromptAvailability,
  enablePromptApi,
  primePromptSession,
  streamWithPromptApi,
  type PromptApi,
} from './PromptApi.ts'

export const LocalAiStatus = Schema.Literals(['checking', 'unavailable', 'downloadable', 'downloading', 'ready'])
export type LocalAiStatus = typeof LocalAiStatus.Type

export interface ChatTransportService {
  readonly checkLocalAvailability: () => Effect.Effect<LocalAiStatus>
  readonly checkFastTranslateCached: () => Effect.Effect<boolean>
  readonly checkOfflineLlmCached: () => Effect.Effect<boolean>
  readonly enableLocalModel: () => Effect.Effect<LocalAiStatus>
  readonly downloadFastTranslate: () => Effect.Effect<void, ProviderUnavailable>
  readonly removeFastTranslate: () => Effect.Effect<void, ProviderUnavailable>
  readonly downloadOfflineLlm: () => Effect.Effect<void, ProviderUnavailable>
  readonly removeOfflineLlm: () => Effect.Effect<void, ProviderUnavailable>
  readonly downloadProgressStream: () => Stream.Stream<number>
  readonly primeLocalModel: (
    nativeLanguage: LanguageCode,
    targetLanguage: LanguageCode,
    extraTargetLanguages: ReadonlyArray<LanguageCode>,
  ) => Effect.Effect<void>
  readonly stream: (request: ChatRequest) => Stream.Stream<ChatStreamEvent, ChatError>
}

const mapAvailability = (availability: string): LocalAiStatus => {
  if (availability === 'available') return 'ready'
  if (availability === 'downloading') return 'downloading'
  if (availability === 'downloadable') return 'downloadable'
  return 'unavailable'
}

const runPackEffect = (action: () => Promise<void>, fallbackMessage: string) =>
  Effect.tryPromise({
    try: action,
    catch: (error) => new ProviderUnavailable({ reason: error instanceof Error ? error.message : fallbackMessage }),
  })

export const makeLocalTransport = (options: {
  readonly promptApi: () => PromptApi | undefined
  readonly translatorApi?: () => BrowserTranslatorApi | undefined
  readonly fastTranslate?: FastTranslateClient
  readonly localLlm?: LocalLlmClient
}): ChatTransportService => {
  const translatorApi = options.translatorApi ?? browserTranslatorApi
  const fastTranslate = options.fastTranslate ?? makeBrowserFastTranslateClient()
  const localLlm = options.localLlm ?? makeBrowserLocalLlmClient()
  const progressListeners = new Set<(percent: number) => void>()
  const emitProgress = (percent: number) => {
    for (const listener of progressListeners) listener(percent)
  }

  return {
    checkLocalAvailability: () => checkPromptAvailability(options.promptApi()).pipe(Effect.map(mapAvailability)),
    checkFastTranslateCached: () => Effect.promise(() => fastTranslate.checkCached()),
    checkOfflineLlmCached: () => Effect.promise(() => localLlm.checkCached()),
    enableLocalModel: () =>
      enablePromptApi(options.promptApi()).pipe(Effect.map((ready) => (ready ? 'ready' : 'unavailable'))),
    downloadFastTranslate: () =>
      runPackEffect(() => fastTranslate.download(emitProgress), 'Could not download fast translator.'),
    removeFastTranslate: () => runPackEffect(() => fastTranslate.remove(), 'Could not remove fast translator.'),
    downloadOfflineLlm: () =>
      runPackEffect(() => localLlm.download(emitProgress), 'Could not download Qwen3 Smart AI.'),
    removeOfflineLlm: () => runPackEffect(() => localLlm.remove(), 'Could not remove Qwen3 Smart AI.'),
    downloadProgressStream: () =>
      Stream.callback<number>((queue) => {
        const listener = (percent: number) => {
          Queue.offerUnsafe(queue, percent)
        }
        return Effect.acquireRelease(
          Effect.sync(() => {
            progressListeners.add(listener)
            return listener
          }),
          (registered) =>
            Effect.sync(() => {
              progressListeners.delete(registered)
            }),
        )
      }),
    primeLocalModel: (nativeLanguage, targetLanguage, extraTargetLanguages) => {
      const api = options.promptApi()
      if (api === undefined) return Effect.void
      return primePromptSession(
        api,
        buildTranslatorSystemPrompt({
          nativeLanguage,
          targetLanguage,
          ...(extraTargetLanguages.length > 0 ? { extraTargetLanguages } : {}),
        }),
      )
    },
    stream: (request) => {
      if (request.intent === 'draft') {
        return streamWithPromptApi(options.promptApi(), request).pipe(
          Stream.catch(() => localLlm.stream(request)),
          Stream.catch(() => fastTranslate.stream(request)),
        )
      }
      return streamWithBrowserTranslator(translatorApi(), request).pipe(
        Stream.catch(() => fastTranslate.stream(request)),
        Stream.catch(() => streamWithPromptApi(options.promptApi(), request)),
        Stream.catch(() => localLlm.stream(request)),
      )
    },
  }
}

export class ChatTransport extends Context.Service<ChatTransport, ChatTransportService>()(
  '@simple-ai-translate/web/ChatTransport',
) {
  static readonly layerLive = Layer.sync(ChatTransport, () => makeLocalTransport({ promptApi: browserPromptApi }))

  static readonly layerTest = (
    events: ReadonlyArray<ChatStreamEvent>,
    localStatus: LocalAiStatus = 'unavailable',
    initialOfflineLlmCached = false,
    initialFastTranslateCached = false,
  ) => {
    let offlineLlmCached = initialOfflineLlmCached
    let fastTranslateCached = initialFastTranslateCached
    return Layer.succeed(
      ChatTransport,
      ChatTransport.of({
        checkLocalAvailability: () => Effect.succeed(localStatus),
        checkFastTranslateCached: () => Effect.sync(() => fastTranslateCached),
        checkOfflineLlmCached: () => Effect.sync(() => offlineLlmCached),
        enableLocalModel: () => Effect.succeed('ready'),
        downloadFastTranslate: () =>
          Effect.sync(() => {
            fastTranslateCached = true
          }),
        removeFastTranslate: () =>
          Effect.sync(() => {
            fastTranslateCached = false
          }),
        downloadOfflineLlm: () =>
          Effect.sync(() => {
            offlineLlmCached = true
          }),
        removeOfflineLlm: () =>
          Effect.sync(() => {
            offlineLlmCached = false
          }),
        downloadProgressStream: () => Stream.empty,
        primeLocalModel: () => Effect.void,
        stream: () => Stream.fromIterable(events),
      }),
    )
  }
}
