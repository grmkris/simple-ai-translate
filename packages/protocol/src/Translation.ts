import { Schema } from 'effect'
import { LanguageCode } from './Language.ts'

export const MAX_SOURCE_CHARS = 4_000

export const TranslationRequest = Schema.Struct({
  sourceText: Schema.String.check(Schema.isTrimmed(), Schema.isNonEmpty(), Schema.isMaxLength(MAX_SOURCE_CHARS)),
  sourceLanguage: LanguageCode,
  targetLanguage: LanguageCode,
})
export type TranslationRequest = typeof TranslationRequest.Type

export const TranslationResult = Schema.Struct({
  translatedText: Schema.String,
  sourceLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  characterCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
})
export type TranslationResult = typeof TranslationResult.Type

export class EmptySourceText extends Schema.TaggedError<EmptySourceText>()('EmptySourceText', {}) {}

export class IdenticalLanguages extends Schema.TaggedError<IdenticalLanguages>()('IdenticalLanguages', {
  language: LanguageCode,
}) {}

export class TranslationUnavailable extends Schema.TaggedError<TranslationUnavailable>()('TranslationUnavailable', {
  reason: Schema.String,
}) {}

export const TranslationError = Schema.Union([EmptySourceText, IdenticalLanguages, TranslationUnavailable])
export type TranslationError = typeof TranslationError.Type
