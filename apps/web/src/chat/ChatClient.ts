import { ChatStreamEvent, ProviderUnavailable, type ChatError, type ChatRequest } from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Schema, Stream } from 'effect'
import * as Sse from 'effect/encoding/Sse'

const decodeEvent = Schema.decodeUnknownEffect(Schema.fromJsonString(ChatStreamEvent))

export interface ChatTransportService {
  readonly stream: (request: ChatRequest) => Stream.Stream<ChatStreamEvent, ChatError>
}

const browserFetch = (input: string, init: RequestInit) => globalThis.fetch(input, init)

const makeLiveTransport = (): ChatTransportService => ({
  stream: (request) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const response = yield* Effect.tryPromise({
          try: (signal) =>
            browserFetch('/api/chat/stream', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(request),
              signal,
            }),
          catch: () => new ProviderUnavailable({ reason: 'Could not connect to translation API.' }),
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
          return yield* Effect.fail(new ProviderUnavailable({ reason: 'Empty response from translation API.' }))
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
              Effect.mapError(() => new ProviderUnavailable({ reason: 'Unreadable event from translation API.' })),
            ),
          ),
          Stream.catchTags({
            Retry: () => Stream.fail(new ProviderUnavailable({ reason: 'Translation stream interrupted.' })),
            SseError: () => Stream.fail(new ProviderUnavailable({ reason: 'Invalid SSE stream from API.' })),
          }),
        )
      }),
    ),
})

export class ChatTransport extends Context.Service<ChatTransport, ChatTransportService>()(
  '@simple-ai-translate/web/ChatTransport',
) {
  static readonly layerLive = Layer.sync(ChatTransport, makeLiveTransport)

  static readonly layerTest = (events: ReadonlyArray<ChatStreamEvent>) =>
    Layer.succeed(
      ChatTransport,
      ChatTransport.of({
        stream: () => Stream.fromIterable(events),
      }),
    )
}
