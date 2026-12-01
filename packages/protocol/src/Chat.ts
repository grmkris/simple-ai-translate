import { Option, Schema } from 'effect'
import { LanguageCode } from './Language.ts'

export const MAX_MESSAGE_CHARS = 8_000
export const MAX_EXTRA_TARGET_LANGUAGES = 2

export const ChatRole = Schema.Literals(['user', 'assistant'])
export type ChatRole = typeof ChatRole.Type

export const ChatTurn = Schema.Struct({
  role: ChatRole,
  text: Schema.String.check(Schema.isMaxLength(MAX_MESSAGE_CHARS)),
})
export type ChatTurn = typeof ChatTurn.Type

export const ChatRequest = Schema.Struct({
  messages: Schema.Array(ChatTurn).check(Schema.isMinLength(1), Schema.isMaxLength(60)),
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  extraTargetLanguages: Schema.optionalKey(
    Schema.Array(LanguageCode).check(Schema.isMaxLength(MAX_EXTRA_TARGET_LANGUAGES)),
  ),
})
export type ChatRequest = typeof ChatRequest.Type

export const ChatStreamDelta = Schema.TaggedStruct('Delta', {
  text: Schema.String,
})

export const ChatStreamDone = Schema.TaggedStruct('Done', {
  model: Schema.String,
  speakText: Schema.String,
  speakLanguage: LanguageCode,
})

export const ChatStreamError = Schema.TaggedStruct('Error', {
  message: Schema.String,
})

export const ChatStreamEvent = Schema.Union([ChatStreamDelta, ChatStreamDone, ChatStreamError])
export type ChatStreamEvent = typeof ChatStreamEvent.Type

export interface TranslationSection {
  readonly text: string
  readonly speakLanguage: LanguageCode
}

const decodeLanguageCode = Schema.decodeUnknownOption(LanguageCode)
const MULTI_LANG_HEADER = /(?:^|\r?\n)===([a-z]{2})\r?\n/giu

export const allTargetLanguagesOf = (
  request: Pick<ChatRequest, 'targetLanguage' | 'extraTargetLanguages'>,
): ReadonlyArray<LanguageCode> => {
  const seen = new Set<LanguageCode>([request.targetLanguage])
  for (const extra of request.extraTargetLanguages ?? []) {
    seen.add(extra)
  }
  return [...seen]
}

export const parseMultiTranslations = (
  raw: string,
  fallbackLanguage: LanguageCode,
): ReadonlyArray<TranslationSection> => {
  const matches = [...raw.matchAll(MULTI_LANG_HEADER)]
  if (matches.length === 0) return [{ text: raw.trim(), speakLanguage: fallbackLanguage }]
  const sections: TranslationSection[] = []
  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i]
    if (current === undefined) continue
    const parsedCode = decodeLanguageCode((current[1] ?? '').toLowerCase())
    const speakLanguage = Option.isSome(parsedCode) ? parsedCode.value : fallbackLanguage
    const start = current.index + current[0].length
    const next = matches[i + 1]
    const end = next === undefined ? raw.length : next.index
    const text = raw.slice(start, end).trim()
    if (text.length > 0) sections.push({ text, speakLanguage })
  }
  return sections.length > 0 ? sections : [{ text: raw.trim(), speakLanguage: fallbackLanguage }]
}

export class ProviderUnavailable extends Schema.TaggedError<ProviderUnavailable>()('ProviderUnavailable', {
  reason: Schema.String,
}) {}

export type ChatError = ProviderUnavailable
