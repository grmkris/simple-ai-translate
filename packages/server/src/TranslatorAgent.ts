import {
  InvalidChatRequest,
  MODEL_FOR_MODE,
  buildTranslatorSystemPrompt,
  toTranslationEventStream,
  type ChatError,
  type ChatRequest,
  type ChatStreamEvent,
  type ChatTurn,
} from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Stream } from 'effect'
import { AlibabaClient, type OpenAiContentPart, type OpenAiMessage } from './AlibabaClient.ts'

const toOpenAiMessage = (turn: ChatTurn): OpenAiMessage => {
  if (turn.role === 'assistant' || turn.images.length === 0) {
    return { role: turn.role, content: turn.text }
  }
  const parts: OpenAiContentPart[] = []
  if (turn.text.trim().length > 0) parts.push({ type: 'text', text: turn.text })
  else parts.push({ type: 'text', text: 'Translate all visible text in this image.' })
  for (const image of turn.images) {
    parts.push({ type: 'image_url', image_url: { url: image.dataUrl } })
  }
  return { role: 'user', content: parts }
}

export const buildCompletionMessages = (request: ChatRequest): ReadonlyArray<OpenAiMessage> => [
  { role: 'system', content: buildTranslatorSystemPrompt(request) },
  ...request.messages.map(toOpenAiMessage),
]

export interface TranslatorAgentService {
  readonly streamTranslate: (request: ChatRequest) => Stream.Stream<ChatStreamEvent, ChatError>
}

export class TranslatorAgent extends Context.Service<TranslatorAgent, TranslatorAgentService>()(
  '@simple-ai-translate/server/TranslatorAgent',
) {
  static readonly layer = Layer.effect(
    TranslatorAgent,
    Effect.gen(function* () {
      const client = yield* AlibabaClient
      return TranslatorAgent.of({
        streamTranslate: (request) =>
          Stream.unwrap(
            Effect.gen(function* () {
              const last = request.messages.at(-1)
              if (last === undefined || (last.text.trim().length === 0 && last.images.length === 0)) {
                return yield* new InvalidChatRequest({ reason: 'Send text or attach an image to translate.' })
              }
              const model = MODEL_FOR_MODE[request.mode]
              const messages = buildCompletionMessages(request)
              const deltas = client.streamChat({
                model,
                messages,
                maxTokens: request.mode === 'deep' ? 2_000 : 1_000,
                enableThinking: false,
              })
              return toTranslationEventStream(deltas, {
                model,
                source: 'cloud',
                fallbackLanguage: request.targetLanguage,
              })
            }),
          ),
      })
    }),
  )
}
