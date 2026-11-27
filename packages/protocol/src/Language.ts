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

export interface PiperVoiceSpec {
  readonly id: string
  readonly label: string
  readonly sizeMb: number
}

export interface LanguageInfo {
  readonly code: LanguageCode
  readonly label: string
  readonly nativeName: string
  readonly bcp47: string
  readonly whisperLanguage: string
  readonly kokoroVoice?: 'af_heart' | 'bf_emma'
  readonly piperVoice?: PiperVoiceSpec
}

export const LANGUAGES: Readonly<Record<LanguageCode, LanguageInfo>> = {
  en: {
    code: 'en',
    label: 'English',
    nativeName: 'English',
    bcp47: 'en-US',
    whisperLanguage: 'english',
    kokoroVoice: 'af_heart',
  },
  sl: {
    code: 'sl',
    label: 'Slovenian',
    nativeName: 'Slovenščina',
    bcp47: 'sl-SI',
    whisperLanguage: 'slovenian',
    piperVoice: { id: 'sl_SI-artur-medium', label: 'Piper Artur (CLARIN.SI)', sizeMb: 63 },
  },
  es: {
    code: 'es',
    label: 'Spanish',
    nativeName: 'Español',
    bcp47: 'es-ES',
    whisperLanguage: 'spanish',
    piperVoice: { id: 'es_ES-davefx-medium', label: 'Piper DaveFX', sizeMb: 63 },
  },
  fr: {
    code: 'fr',
    label: 'French',
    nativeName: 'Français',
    bcp47: 'fr-FR',
    whisperLanguage: 'french',
    piperVoice: { id: 'fr_FR-siwis-medium', label: 'Piper Siwis', sizeMb: 63 },
  },
  de: {
    code: 'de',
    label: 'German',
    nativeName: 'Deutsch',
    bcp47: 'de-DE',
    whisperLanguage: 'german',
    piperVoice: { id: 'de_DE-thorsten-medium', label: 'Piper Thorsten', sizeMb: 63 },
  },
  it: {
    code: 'it',
    label: 'Italian',
    nativeName: 'Italiano',
    bcp47: 'it-IT',
    whisperLanguage: 'italian',
    piperVoice: { id: 'it_IT-riccardo-x_low', label: 'Piper Riccardo', sizeMb: 29 },
  },
  pt: {
    code: 'pt',
    label: 'Portuguese',
    nativeName: 'Português',
    bcp47: 'pt-PT',
    whisperLanguage: 'portuguese',
    piperVoice: { id: 'pt_BR-faber-medium', label: 'Piper Faber', sizeMb: 63 },
  },
  ja: {
    code: 'ja',
    label: 'Japanese',
    nativeName: '日本語',
    bcp47: 'ja-JP',
    whisperLanguage: 'japanese',
  },
  zh: {
    code: 'zh',
    label: 'Chinese',
    nativeName: '中文',
    bcp47: 'zh-CN',
    whisperLanguage: 'chinese',
    piperVoice: { id: 'zh_CN-huayan-medium', label: 'Piper Huayan', sizeMb: 63 },
  },
  ko: {
    code: 'ko',
    label: 'Korean',
    nativeName: '한국어',
    bcp47: 'ko-KR',
    whisperLanguage: 'korean',
  },
  hr: {
    code: 'hr',
    label: 'Croatian',
    nativeName: 'Hrvatski',
    bcp47: 'hr-HR',
    whisperLanguage: 'croatian',
  },
  nl: {
    code: 'nl',
    label: 'Dutch',
    nativeName: 'Nederlands',
    bcp47: 'nl-NL',
    whisperLanguage: 'dutch',
    piperVoice: { id: 'nl_NL-mls-medium', label: 'Piper MLS', sizeMb: 63 },
  },
  pl: {
    code: 'pl',
    label: 'Polish',
    nativeName: 'Polski',
    bcp47: 'pl-PL',
    whisperLanguage: 'polish',
    piperVoice: { id: 'pl_PL-darkman-medium', label: 'Piper Darkman', sizeMb: 63 },
  },
  el: {
    code: 'el',
    label: 'Greek',
    nativeName: 'Ελληνικά',
    bcp47: 'el-GR',
    whisperLanguage: 'greek',
    piperVoice: { id: 'el_GR-rapunzelina-low', label: 'Piper Rapunzelina', sizeMb: 63 },
  },
  tr: {
    code: 'tr',
    label: 'Turkish',
    nativeName: 'Türkçe',
    bcp47: 'tr-TR',
    whisperLanguage: 'turkish',
    piperVoice: { id: 'tr_TR-dfki-medium', label: 'Piper DFKI', sizeMb: 63 },
  },
  ar: {
    code: 'ar',
    label: 'Arabic',
    nativeName: 'العربية',
    bcp47: 'ar-SA',
    whisperLanguage: 'arabic',
    piperVoice: { id: 'ar_JO-kareem-medium', label: 'Piper Kareem', sizeMb: 63 },
  },
  th: {
    code: 'th',
    label: 'Thai',
    nativeName: 'ไทย',
    bcp47: 'th-TH',
    whisperLanguage: 'thai',
  },
  vi: {
    code: 'vi',
    label: 'Vietnamese',
    nativeName: 'Tiếng Việt',
    bcp47: 'vi-VN',
    whisperLanguage: 'vietnamese',
    piperVoice: { id: 'vi_VN-vais1000-medium', label: 'Piper VAIS 1000', sizeMb: 63 },
  },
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

export const localVoicePackOf = (
  code: LanguageCode,
):
  | { readonly kind: 'kokoro' | 'piper'; readonly id: string; readonly label: string; readonly sizeMb: number }
  | undefined => {
  const info = LANGUAGES[code]
  if (info.kokoroVoice !== undefined) {
    return { kind: 'kokoro', id: 'kokoro-82m', label: 'Kokoro-82M (WebGPU/WASM)', sizeMb: 86 }
  }
  if (info.piperVoice !== undefined) {
    return { kind: 'piper', ...info.piperVoice }
  }
  return undefined
}
