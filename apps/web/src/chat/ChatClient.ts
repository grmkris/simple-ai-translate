import {
  ProviderUnavailable,
  buildTranslatorSystemPrompt,
  type ChatError,
  type ChatRequest,
  type ChatStreamEvent,
  type LanguageCode,
} from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Queue, Schema, Stream } from 'effect'
import type { DownloadProgress } from '../workers/webgpu.ts'
import { browserTranslatorApi, streamWithBrowserTranslator, type BrowserTranslatorApi } from './BrowserTranslatorApi.ts'
import { makeBrowserFastTranslateClient, type FastTranslateClient } from './FastTranslateClient.ts'
import { DEFAULT_LOCAL_LLM_ID, LOCAL_LLM_SPECS, type LocalLlmId } from './LocalLlmCatalog.ts'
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
  readonly listCachedLocalLlms: () => Effect.Effect<ReadonlyArray<LocalLlmId>>
  readonly enableLocalModel: () => Effect.Effect<LocalAiStatus>
  readonly downloadFastTranslate: () => Effect.Effect<void, ProviderUnavailable>
  readonly removeFastTranslate: () => Effect.Effect<void, ProviderUnavailable>
  readonly downloadLocalLlm: (modelId: LocalLlmId) => Effect.Effect<void, ProviderUnavailable>
  readonly removeLocalLlm: (modelId: LocalLlmId) => Effect.Effect<void, ProviderUnavailable>
  readonly downloadProgressStream: () => Stream.Stream<DownloadProgress>
  readonly primeLocalModel: (
    nativeLanguage: LanguageCode,
    targetLanguage: LanguageCode,
    extraTargetLanguages: ReadonlyArray<LanguageCode>,
  ) => Effect.Effect<void>
  readonly stream: (request: ChatRequest, preferredLocalLlm?: LocalLlmId) => Stream.Stream<ChatStreamEvent, ChatError>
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
  const progressListeners = new Set<(progress: DownloadProgress) => void>()
  const emitProgress = (progress: DownloadProgress) => {
    for (const listener of progressListeners) listener(progress)
  }

  return {
    checkLocalAvailability: () => checkPromptAvailability(options.promptApi()).pipe(Effect.map(mapAvailability)),
    checkFastTranslateCached: () => Effect.promise(() => fastTranslate.checkCached()),
    listCachedLocalLlms: () => Effect.promise(() => localLlm.listCached()),
    enableLocalModel: () =>
      enablePromptApi(options.promptApi()).pipe(Effect.map((ready) => (ready ? 'ready' : 'unavailable'))),
    downloadFastTranslate: () =>
      runPackEffect(() => fastTranslate.download(emitProgress), 'Could not download fast translator.'),
    removeFastTranslate: () => runPackEffect(() => fastTranslate.remove(), 'Could not remove fast translator.'),
    downloadLocalLlm: (modelId) =>
      runPackEffect(
        () => localLlm.download(modelId, emitProgress),
        `Could not download ${LOCAL_LLM_SPECS[modelId].label}.`,
      ),
    removeLocalLlm: (modelId) =>
      runPackEffect(() => localLlm.remove(modelId), `Could not remove ${LOCAL_LLM_SPECS[modelId].label}.`),
    downloadProgressStream: () =>
      Stream.callback<DownloadProgress>((queue) => {
        const listener = (progress: DownloadProgress) => {
          Queue.offerUnsafe(queue, progress)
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
    stream: (request, preferredLocalLlm = DEFAULT_LOCAL_LLM_ID) => {
      if (request.intent === 'draft') {
        return streamWithPromptApi(options.promptApi(), request).pipe(
          Stream.catch(() => localLlm.stream(request, preferredLocalLlm)),
          Stream.catch(() => fastTranslate.stream(request)),
        )
      }
      return streamWithBrowserTranslator(translatorApi(), request).pipe(
        Stream.catch(() => fastTranslate.stream(request)),
        Stream.catch(() => streamWithPromptApi(options.promptApi(), request)),
        Stream.catch(() => localLlm.stream(request, preferredLocalLlm)),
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
    initialCachedLocalLlms: ReadonlyArray<LocalLlmId> = [],
    initialFastTranslateCached = false,
  ) => {
    const cachedLlms = new Set<LocalLlmId>(initialCachedLocalLlms)
    let fastTranslateCached = initialFastTranslateCached
    return Layer.succeed(
      ChatTransport,
      ChatTransport.of({
        checkLocalAvailability: () => Effect.succeed(localStatus),
        checkFastTranslateCached: () => Effect.sync(() => fastTranslateCached),
        listCachedLocalLlms: () => Effect.sync(() => [...cachedLlms]),
        enableLocalModel: () => Effect.succeed('ready'),
        downloadFastTranslate: () =>
          Effect.sync(() => {
            fastTranslateCached = true
          }),
        removeFastTranslate: () =>
          Effect.sync(() => {
            fastTranslateCached = false
          }),
        downloadLocalLlm: (modelId) =>
          Effect.sync(() => {
            cachedLlms.add(modelId)
          }),
        removeLocalLlm: (modelId) =>
          Effect.sync(() => {
            cachedLlms.delete(modelId)
          }),
        downloadProgressStream: () => Stream.empty,
        primeLocalModel: () => Effect.void,
        stream: () => Stream.fromIterable(events),
      }),
    )
  }
}
