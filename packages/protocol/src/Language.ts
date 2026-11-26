import { Schema } from 'effect'

export const LanguageCode = Schema.Literals(['en', 'sl', 'de', 'es', 'fr', 'ja'])
export type LanguageCode = typeof LanguageCode.Type

export const LANGUAGE_LABELS: Readonly<Record<LanguageCode, string>> = {
  en: 'English',
  sl: 'Slovenian',
  de: 'German',
  es: 'Spanish',
  fr: 'French',
  ja: 'Japanese',
}

export const SUPPORTED_LANGUAGES: ReadonlyArray<LanguageCode> = ['en', 'sl', 'de', 'es', 'fr', 'ja']
