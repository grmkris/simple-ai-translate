import { Schema } from 'effect'
import { LanguageCode } from './Language.ts'

export const MAX_MESSAGE_CHARS = 8_000
export const MAX_IMAGES_PER_MESSAGE = 4
export const MAX_IMAGE_DATA_URL_CHARS = 6_000_000

export const ChatMode = Schema.Literals(['instant', 'deep'])
export type ChatMode = typeof ChatMode.Type

export const MODEL_FOR_MODE: Readonly<Record<ChatMode, string>> = {
  instant: 'qwen3.8-flash',
  deep: 'qwen4-max',
}

export const ImageMimeType = Schema.Literals(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
export type ImageMimeType = typeof ImageMimeType.Type

export const ImageAttachment = Schema.Struct({
  id: Schema.String.check(Schema.isNonEmpty()),
  name: Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(200)),
  mimeType: ImageMimeType,
  dataUrl: Schema.String.check(
    Schema.isPattern(/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/u),
    Schema.isMaxLength(MAX_IMAGE_DATA_URL_CHARS),
  ),
})
export type ImageAttachment = typeof ImageAttachment.Type

export const ChatRole = Schema.Literals(['user', 'assistant'])
export type ChatRole = typeof ChatRole.Type

export const ChatTurn = Schema.Struct({
  role: ChatRole,
  text: Schema.String.check(Schema.isMaxLength(MAX_MESSAGE_CHARS)),
  images: Schema.Array(ImageAttachment).check(Schema.isMaxLength(MAX_IMAGES_PER_MESSAGE)),
})
export type ChatTurn = typeof ChatTurn.Type

export const ChatRequest = Schema.Struct({
  messages: Schema.Array(ChatTurn).check(Schema.isMinLength(1), Schema.isMaxLength(60)),
  nativeLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  mode: ChatMode,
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

export const splitTranslationParts = (raw: string): { readonly primary: string; readonly note: string } => {
  const separator = /\r?\n---+\r?\n/u
  const match = separator.exec(raw)
  if (match === null) return { primary: raw.trim(), note: '' }
  return {
    primary: raw.slice(0, match.index).trim(),
    note: raw.slice(match.index + match[0].length).trim(),
  }
}

export class ProviderUnavailable extends Schema.TaggedError<ProviderUnavailable>()('ProviderUnavailable', {
  reason: Schema.String,
}) {}

export class ProviderRateLimited extends Schema.TaggedError<ProviderRateLimited>()('ProviderRateLimited', {
  reason: Schema.String,
}) {}

export class ProviderRefused extends Schema.TaggedError<ProviderRefused>()('ProviderRefused', {
  status: Schema.Int,
  reason: Schema.String,
}) {}

export class InvalidChatRequest extends Schema.TaggedError<InvalidChatRequest>()('InvalidChatRequest', {
  reason: Schema.String,
}) {}

export const ChatError = Schema.Union([ProviderUnavailable, ProviderRateLimited, ProviderRefused, InvalidChatRequest])
export type ChatError = typeof ChatError.Type
