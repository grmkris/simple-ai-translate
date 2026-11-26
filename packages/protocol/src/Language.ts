import { Schema } from 'effect'

export const LanguageCode = Schema.Literals([
  'en',
  'sl',
  'es',
  'fr',
  'de',
  'it',
  'pt',
  'ja',
  'zh',
  'ko',
  'hr',
  'nl',
  'pl',
  'el',
  'tr',
  'ar',
  'th',
  'vi',
])
export type LanguageCode = typeof LanguageCode.Type

export interface LanguageInfo {
  readonly code: LanguageCode
  readonly label: string
  readonly nativeName: string
  readonly bcp47: string
  readonly kokoroVoice?: 'af_heart' | 'bf_emma'
}

export const LANGUAGES: Readonly<Record<LanguageCode, LanguageInfo>> = {
  en: { code: 'en', label: 'English', nativeName: 'English', bcp47: 'en-US', kokoroVoice: 'af_heart' },
  sl: { code: 'sl', label: 'Slovenian', nativeName: 'Slovenščina', bcp47: 'sl-SI' },
  es: { code: 'es', label: 'Spanish', nativeName: 'Español', bcp47: 'es-ES' },
  fr: { code: 'fr', label: 'French', nativeName: 'Français', bcp47: 'fr-FR' },
  de: { code: 'de', label: 'German', nativeName: 'Deutsch', bcp47: 'de-DE' },
  it: { code: 'it', label: 'Italian', nativeName: 'Italiano', bcp47: 'it-IT' },
  pt: { code: 'pt', label: 'Portuguese', nativeName: 'Português', bcp47: 'pt-PT' },
  ja: { code: 'ja', label: 'Japanese', nativeName: '日本語', bcp47: 'ja-JP' },
  zh: { code: 'zh', label: 'Chinese', nativeName: '中文', bcp47: 'zh-CN' },
  ko: { code: 'ko', label: 'Korean', nativeName: '한국어', bcp47: 'ko-KR' },
  hr: { code: 'hr', label: 'Croatian', nativeName: 'Hrvatski', bcp47: 'hr-HR' },
  nl: { code: 'nl', label: 'Dutch', nativeName: 'Nederlands', bcp47: 'nl-NL' },
  pl: { code: 'pl', label: 'Polish', nativeName: 'Polski', bcp47: 'pl-PL' },
  el: { code: 'el', label: 'Greek', nativeName: 'Ελληνικά', bcp47: 'el-GR' },
  tr: { code: 'tr', label: 'Turkish', nativeName: 'Türkçe', bcp47: 'tr-TR' },
  ar: { code: 'ar', label: 'Arabic', nativeName: 'العربية', bcp47: 'ar-SA' },
  th: { code: 'th', label: 'Thai', nativeName: 'ไทย', bcp47: 'th-TH' },
  vi: { code: 'vi', label: 'Vietnamese', nativeName: 'Tiếng Việt', bcp47: 'vi-VN' },
}

export const SUPPORTED_LANGUAGES: ReadonlyArray<LanguageCode> = [
  'en',
  'sl',
  'es',
  'fr',
  'de',
  'it',
  'pt',
  'ja',
  'zh',
  'ko',
  'hr',
  'nl',
  'pl',
  'el',
  'tr',
  'ar',
  'th',
  'vi',
]

export const LANGUAGE_LABELS: Readonly<Record<LanguageCode, string>> = {
  en: 'English',
  sl: 'Slovenian',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ja: 'Japanese',
  zh: 'Chinese',
  ko: 'Korean',
  hr: 'Croatian',
  nl: 'Dutch',
  pl: 'Polish',
  el: 'Greek',
  tr: 'Turkish',
  ar: 'Arabic',
  th: 'Thai',
  vi: 'Vietnamese',
}
