import {
  ProviderRateLimited,
  ProviderRefused,
  ProviderUnavailable,
  type ChatError,
} from '@simple-ai-translate/protocol'
import { Config, Context, Effect, Layer, Redacted, Schema, Stream } from 'effect'
import * as Sse from 'effect/encoding/Sse'

export const ALIBABA_TOKEN_PLAN_BASE_URL = 'https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1'

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>

export interface OpenAiContentPart {
  readonly type: 'text' | 'image_url'
  readonly text?: string
  readonly image_url?: { readonly url: string }
}

export interface OpenAiMessage {
  readonly role: 'system' | 'user' | 'assistant'
  readonly content: string | ReadonlyArray<OpenAiContentPart>
}

interface CompletionInput {
  readonly model: string
  readonly messages: ReadonlyArray<OpenAiMessage>
  readonly maxTokens: number
  readonly enableThinking: boolean
}

export interface AlibabaClientService {
  readonly streamChat: (input: CompletionInput) => Stream.Stream<string, ChatError>
}

const SseChunk = Schema.Struct({
  choices: Schema.Array(
    Schema.Struct({
      delta: Schema.optionalKey(
        Schema.Struct({
          content: Schema.optionalKey(Schema.NullOr(Schema.String)),
        }),
      ),
    }),
  ),
})
const decodeChunk = Schema.decodeUnknownEffect(Schema.fromJsonString(SseChunk))

const errorFromStatus = (status: number, body: string): ChatError => {
  if (status === 429) return new ProviderRateLimited({ reason: 'Alibaba Token Plan rate limit reached.' })
  if (status === 408 || status >= 500) {
    return new ProviderUnavailable({ reason: `Alibaba Token Plan upstream error (HTTP ${String(status)}).` })
  }
  return new ProviderRefused({ status, reason: body.slice(0, 240) || `HTTP ${String(status)}` })
}

export const makeAlibabaClient = (settings: {
  readonly baseUrl: string
  readonly apiKey: Redacted.Redacted
  readonly fetch?: FetchLike
}): AlibabaClientService => {
  const fetchImpl = settings.fetch ?? defaultFetch
  return {
    streamChat: (input) =>
      Stream.unwrap(
        Effect.gen(function* () {
          const response = yield* Effect.tryPromise({
            try: (signal) =>
              fetchImpl(`${settings.baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                  authorization: `Bearer ${Redacted.value(settings.apiKey)}`,
                  'content-type': 'application/json',
                },
                body: JSON.stringify({
                  model: input.model,
                  messages: input.messages,
                  max_tokens: input.maxTokens,
                  stream: true,
                  enable_thinking: input.enableThinking,
                }),
                signal,
              }),
            catch: () => new ProviderUnavailable({ reason: 'Could not reach Alibaba Token Plan.' }),
          })
          if (!response.ok) {
            const text = yield* Effect.promise(() => response.text().catch(() => ''))
            return yield* Effect.fail(errorFromStatus(response.status, text))
          }
          const body = response.body
          if (body === null) {
            return yield* Effect.fail(new ProviderUnavailable({ reason: 'Provider returned an empty stream.' }))
          }
          return Stream.fromReadableStream({
            evaluate: () => body,
            onError: () => new ProviderUnavailable({ reason: 'Interrupted while reading translation stream.' }),
          }).pipe(
            Stream.decodeText(),
            Stream.pipeThroughChannel(Sse.decode()),
            Stream.map(({ data }) => data.trim()),
            Stream.takeWhile((data) => data !== '[DONE]'),
            Stream.filter((data) => data.length > 0),
            Stream.mapEffect((data) =>
              decodeChunk(data).pipe(
                Effect.map((chunk) => chunk.choices[0]?.delta?.content ?? ''),
                Effect.mapError(
                  () => new ProviderUnavailable({ reason: 'Unexpected streaming payload from provider.' }),
                ),
              ),
            ),
            Stream.filter((delta) => delta.length > 0),
            Stream.catchTags({
              Retry: () => Stream.fail(new ProviderUnavailable({ reason: 'Stream interrupted.' })),
              SseError: () => Stream.fail(new ProviderUnavailable({ reason: 'Malformed event stream from provider.' })),
            }),
          )
        }),
      ),
  }
}

const defaultFetch: FetchLike = (input, init) => globalThis.fetch(input, init)

export class AlibabaClient extends Context.Service<AlibabaClient, AlibabaClientService>()(
  '@simple-ai-translate/server/AlibabaClient',
) {
  static readonly layerFromEnv = (fetchImpl: FetchLike = defaultFetch) =>
    Layer.effect(
      AlibabaClient,
      Effect.gen(function* () {
        const apiKey = yield* Config.Redacted('ALIBABA_TOKEN_PLAN_API_KEY')
        const baseUrl = yield* Config.String('ALIBABA_TOKEN_PLAN_BASE_URL').pipe(
          Config.withDefault(ALIBABA_TOKEN_PLAN_BASE_URL),
        )
        return AlibabaClient.of(makeAlibabaClient({ baseUrl, apiKey, fetch: fetchImpl }))
      }),
    )

  static readonly layerTest = (chunks: ReadonlyArray<string>) =>
    Layer.succeed(
      AlibabaClient,
      AlibabaClient.of({
        streamChat: () => Stream.fromIterable(chunks),
      }),
    )
}
