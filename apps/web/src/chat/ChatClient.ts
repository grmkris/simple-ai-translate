import {
  ChatStreamEvent,
  ProviderUnavailable,
  buildTranslatorSystemPrompt,
  type ChatError,
  type ChatRequest,
  type LanguageCode,
} from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Schema, Stream } from 'effect'
import * as Sse from 'effect/encoding/Sse'
import { browserTranslatorApi, streamWithBrowserTranslator, type BrowserTranslatorApi } from './BrowserTranslatorApi.ts'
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

const decodeEvent = Schema.decodeUnknownEffect(Schema.fromJsonString(ChatStreamEvent))

export type BrowserFetchLike = (input: string, init: RequestInit) => Promise<Response>

export interface ChatTransportService {
  readonly checkLocalAvailability: () => Effect.Effect<LocalAiStatus>
  readonly enableLocalModel: () => Effect.Effect<LocalAiStatus>
  readonly primeLocalModel: (
    nativeLanguage: LanguageCode,
    targetLanguage: LanguageCode,
    extraTargetLanguages: ReadonlyArray<LanguageCode>,
  ) => Effect.Effect<void>
  readonly stream: (request: ChatRequest) => Stream.Stream<ChatStreamEvent, ChatError>
}

const defaultBrowserFetch: BrowserFetchLike = (input, init) => globalThis.fetch(input, init)

const mapAvailability = (availability: string): LocalAiStatus => {
  if (availability === 'available') return 'ready'
  if (availability === 'downloading') return 'downloading'
  if (availability === 'downloadable') return 'downloadable'
  return 'unavailable'
}

const streamFromCloudApi = (
  request: ChatRequest,
  fetchImpl: BrowserFetchLike,
): Stream.Stream<ChatStreamEvent, ChatError> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const response = yield* Effect.tryPromise({
        try: (signal) =>
          fetchImpl('/api/chat/stream', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(request),
            signal,
          }),
        catch: () => new ProviderUnavailable({ reason: 'Could not reach cloud backup translation API.' }),
      })
      if (!response.ok) {
        const text = yield* Effect.promise(() => response.text().catch(() => ''))
        return yield* Effect.fail(
          new ProviderUnavailable({
            reason: text.length > 0 ? text.slice(0, 200) : `HTTP ${String(response.status)}`,
          }),
        )
      }
      const body = response.body
      if (body === null) {
        return yield* Effect.fail(new ProviderUnavailable({ reason: 'Empty response from cloud backup API.' }))
      }
      return Stream.fromReadableStream({
        evaluate: () => body,
        onError: () => new ProviderUnavailable({ reason: 'Connection dropped while streaming translation.' }),
      }).pipe(
        Stream.decodeText(),
        Stream.pipeThroughChannel(Sse.decode()),
        Stream.map(({ data }) => data.trim()),
        Stream.filter((data) => data.length > 0),
        Stream.mapEffect((data) =>
          decodeEvent(data).pipe(
            Effect.mapError(() => new ProviderUnavailable({ reason: 'Unreadable event from cloud backup API.' })),
          ),
        ),
        Stream.catchTags({
          Retry: () => Stream.fail(new ProviderUnavailable({ reason: 'Translation stream interrupted.' })),
          SseError: () => Stream.fail(new ProviderUnavailable({ reason: 'Invalid SSE stream from API.' })),
        }),
      )
    }),
  )

export const makeHybridTransport = (options: {
  readonly promptApi: () => PromptApi | undefined
  readonly translatorApi?: () => BrowserTranslatorApi | undefined
  readonly fetch?: BrowserFetchLike
}): ChatTransportService => {
  const fetchImpl = options.fetch ?? defaultBrowserFetch
  const translatorApi = options.translatorApi ?? browserTranslatorApi
  return {
    checkLocalAvailability: () => checkPromptAvailability(options.promptApi()).pipe(Effect.map(mapAvailability)),
    enableLocalModel: () =>
      enablePromptApi(options.promptApi()).pipe(Effect.map((ready) => (ready ? 'ready' : 'unavailable'))),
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
      if (request.mode === 'deep') {
        return streamFromCloudApi(request, fetchImpl)
      }
      return streamWithBrowserTranslator(translatorApi(), request).pipe(
        Stream.catch(() => streamWithPromptApi(options.promptApi(), request)),
        Stream.catch(() => streamFromCloudApi(request, fetchImpl)),
      )
    },
  }
}

export class ChatTransport extends Context.Service<ChatTransport, ChatTransportService>()(
  '@simple-ai-translate/web/ChatTransport',
) {
  static readonly layerLive = Layer.sync(ChatTransport, () =>
    makeHybridTransport({ promptApi: browserPromptApi, fetch: defaultBrowserFetch }),
  )

  static readonly layerTest = (events: ReadonlyArray<ChatStreamEvent>, localStatus: LocalAiStatus = 'unavailable') =>
    Layer.succeed(
      ChatTransport,
      ChatTransport.of({
        checkLocalAvailability: () => Effect.succeed(localStatus),
        enableLocalModel: () => Effect.succeed('ready'),
        primeLocalModel: () => Effect.void,
        stream: () => Stream.fromIterable(events),
      }),
    )
}
