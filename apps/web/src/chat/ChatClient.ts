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
  readonly checkOfflineLlmCached: () => Effect.Effect<boolean>
  readonly enableLocalModel: () => Effect.Effect<LocalAiStatus>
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

export const makeLocalTransport = (options: {
  readonly promptApi: () => PromptApi | undefined
  readonly translatorApi?: () => BrowserTranslatorApi | undefined
  readonly localLlm?: LocalLlmClient
}): ChatTransportService => {
  const translatorApi = options.translatorApi ?? browserTranslatorApi
  const localLlm = options.localLlm ?? makeBrowserLocalLlmClient()
  const progressListeners = new Set<(percent: number) => void>()
  const emitProgress = (percent: number) => {
    for (const listener of progressListeners) listener(percent)
  }

  return {
    checkLocalAvailability: () => checkPromptAvailability(options.promptApi()).pipe(Effect.map(mapAvailability)),
    checkOfflineLlmCached: () => Effect.promise(() => localLlm.checkCached()),
    enableLocalModel: () =>
      enablePromptApi(options.promptApi()).pipe(Effect.map((ready) => (ready ? 'ready' : 'unavailable'))),
    downloadOfflineLlm: () =>
      Effect.tryPromise({
        try: () => localLlm.download(emitProgress),
        catch: (error) =>
          new ProviderUnavailable({
            reason: error instanceof Error ? error.message : 'Could not download offline translator model.',
          }),
      }),
    removeOfflineLlm: () =>
      Effect.tryPromise({
        try: () => localLlm.remove(),
        catch: (error) =>
          new ProviderUnavailable({
            reason: error instanceof Error ? error.message : 'Could not remove offline translator model.',
          }),
      }),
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
    stream: (request) =>
      streamWithBrowserTranslator(translatorApi(), request).pipe(
        Stream.catch(() => streamWithPromptApi(options.promptApi(), request)),
        Stream.catch(() => localLlm.stream(request)),
      ),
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
  ) => {
    let offlineLlmCached = initialOfflineLlmCached
    return Layer.succeed(
      ChatTransport,
      ChatTransport.of({
        checkLocalAvailability: () => Effect.succeed(localStatus),
        checkOfflineLlmCached: () => Effect.sync(() => offlineLlmCached),
        enableLocalModel: () => Effect.succeed('ready'),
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
