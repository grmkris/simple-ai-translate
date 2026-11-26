import {
  InvalidChatRequest,
  LANGUAGES,
  MODEL_FOR_MODE,
  splitTranslationParts,
  type ChatError,
  type ChatRequest,
  type ChatStreamEvent,
  type ChatTurn,
} from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Stream } from 'effect'
import { AlibabaClient, type OpenAiContentPart, type OpenAiMessage } from './AlibabaClient.ts'

export const buildSystemPrompt = (request: Pick<ChatRequest, 'nativeLanguage' | 'targetLanguage'>): string => {
  const native = LANGUAGES[request.nativeLanguage]
  const target = LANGUAGES[request.targetLanguage]
  return [
    `You are an instant, natural travel translator between ${native.label} (${native.nativeName}) and ${target.label} (${target.nativeName}).`,
    `If the user writes in ${native.label}, translate directly into natural, idiomatic ${target.label} as locals actually speak it.`,
    `If the user writes in ${target.label} or another foreign language, translate clearly into ${native.label}.`,
    'When the user attaches one or more photos (menus, signs, labels, receipts, instructions, tickets), read all relevant text in the image and translate it clearly.',
    'Format every reply in two clean sections separated by a single line containing only `---` when a short note helps:',
    '1. First, write ONLY the clean direct translation (no intro, no quotes, no meta-commentary). This first section may be spoken aloud verbatim via text-to-speech.',
    '2. Optionally, after `---`, add at most 2 concise bullet points in the user native language for phonetic guidance, politeness register, or critical cultural/menu/ingredient notes.',
    'Keep replies immediate, accurate, and concise. Never mention being an AI or ask filler questions.',
  ].join('\n')
}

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
  { role: 'system', content: buildSystemPrompt(request) },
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
              const buffer: string[] = []
              return client
                .streamChat({
                  model,
                  messages,
                  maxTokens: request.mode === 'deep' ? 2_000 : 1_000,
                  enableThinking: false,
                })
                .pipe(
                  Stream.map((delta): ChatStreamEvent => {
                    buffer.push(delta)
                    return { _tag: 'Delta', text: delta }
                  }),
                  Stream.concat(
                    Stream.suspend(() => {
                      const { primary } = splitTranslationParts(buffer.join(''))
                      return Stream.succeed<ChatStreamEvent>({
                        _tag: 'Done',
                        model,
                        speakText: primary,
                        speakLanguage: request.targetLanguage,
                      })
                    }),
                  ),
                )
            }),
          ),
      })
    }),
  )
}
