import { Schema } from 'effect'

export const SUPPORTED_LANGUAGES = [
  'en',
  'sl',
  'es',
  'fr',
  'de',
  'it',
  'pt',
  'nl',
  'pl',
  'el',
  'cs',
  'sk',
  'hu',
  'ro',
  'sv',
  'da',
  'fi',
  'hr',
  'ca',
  'no',
  'is',
  'sr',
  'uk',
  'ru',
  'zh',
  'ja',
  'ko',
  'tr',
  'ar',
  'th',
  'vi',
] as const

export const LanguageCode = Schema.Literals(SUPPORTED_LANGUAGES)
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
  readonly nonLatinScript?: boolean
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
    nonLatinScript: true,
    piperVoice: { id: 'el_GR-rapunzelina-low', label: 'Piper Rapunzelina', sizeMb: 63 },
  },
  cs: {
    code: 'cs',
    label: 'Czech',
    nativeName: 'Čeština',
    bcp47: 'cs-CZ',
    whisperLanguage: 'czech',
    piperVoice: { id: 'cs_CZ-jirka-medium', label: 'Piper Jirka', sizeMb: 63 },
  },
  sk: {
    code: 'sk',
    label: 'Slovak',
    nativeName: 'Slovenčina',
    bcp47: 'sk-SK',
    whisperLanguage: 'slovak',
    piperVoice: { id: 'sk_SK-lili-medium', label: 'Piper Lili', sizeMb: 63 },
  },
  hu: {
    code: 'hu',
    label: 'Hungarian',
    nativeName: 'Magyar',
    bcp47: 'hu-HU',
    whisperLanguage: 'hungarian',
    piperVoice: { id: 'hu_HU-anna-medium', label: 'Piper Anna', sizeMb: 63 },
  },
  ro: {
    code: 'ro',
    label: 'Romanian',
    nativeName: 'Română',
    bcp47: 'ro-RO',
    whisperLanguage: 'romanian',
    piperVoice: { id: 'ro_RO-mihai-medium', label: 'Piper Mihai', sizeMb: 63 },
  },
  sv: {
    code: 'sv',
    label: 'Swedish',
    nativeName: 'Svenska',
    bcp47: 'sv-SE',
    whisperLanguage: 'swedish',
    piperVoice: { id: 'sv_SE-nst-medium', label: 'Piper NST', sizeMb: 63 },
  },
  da: {
    code: 'da',
    label: 'Danish',
    nativeName: 'Dansk',
    bcp47: 'da-DK',
    whisperLanguage: 'danish',
    piperVoice: { id: 'da_DK-talesyntese-medium', label: 'Piper Talesyntese', sizeMb: 63 },
  },
  fi: {
    code: 'fi',
    label: 'Finnish',
    nativeName: 'Suomi',
    bcp47: 'fi-FI',
    whisperLanguage: 'finnish',
    piperVoice: { id: 'fi_FI-harri-medium', label: 'Piper Harri', sizeMb: 63 },
  },
  hr: {
    code: 'hr',
    label: 'Croatian',
    nativeName: 'Hrvatski',
    bcp47: 'hr-HR',
    whisperLanguage: 'croatian',
  },
  ca: {
    code: 'ca',
    label: 'Catalan',
    nativeName: 'Català',
    bcp47: 'ca-ES',
    whisperLanguage: 'catalan',
    piperVoice: { id: 'ca_ES-upc_ona-medium', label: 'Piper Ona', sizeMb: 63 },
  },
  no: {
    code: 'no',
    label: 'Norwegian',
    nativeName: 'Norsk',
    bcp47: 'nb-NO',
    whisperLanguage: 'norwegian',
    piperVoice: { id: 'no_NO-talesyntese-medium', label: 'Piper Talesyntese', sizeMb: 63 },
  },
  is: {
    code: 'is',
    label: 'Icelandic',
    nativeName: 'Íslenska',
    bcp47: 'is-IS',
    whisperLanguage: 'icelandic',
    piperVoice: { id: 'is_IS-salka-medium', label: 'Piper Salka', sizeMb: 63 },
  },
  sr: {
    code: 'sr',
    label: 'Serbian',
    nativeName: 'Srpski',
    bcp47: 'sr-RS',
    whisperLanguage: 'serbian',
    piperVoice: { id: 'sr_RS-serbski_institut-medium', label: 'Piper Serbski Institut', sizeMb: 63 },
  },
  uk: {
    code: 'uk',
    label: 'Ukrainian',
    nativeName: 'Українська',
    bcp47: 'uk-UA',
    whisperLanguage: 'ukrainian',
    nonLatinScript: true,
    piperVoice: { id: 'uk_UA-ukrainian_tts-medium', label: 'Piper Ukrainian', sizeMb: 63 },
  },
  ru: {
    code: 'ru',
    label: 'Russian',
    nativeName: 'Русский',
    bcp47: 'ru-RU',
    whisperLanguage: 'russian',
    nonLatinScript: true,
    piperVoice: { id: 'ru_RU-irina-medium', label: 'Piper Irina', sizeMb: 63 },
  },
  zh: {
    code: 'zh',
    label: 'Chinese',
    nativeName: '中文',
    bcp47: 'zh-CN',
    whisperLanguage: 'chinese',
    nonLatinScript: true,
    piperVoice: { id: 'zh_CN-huayan-medium', label: 'Piper Huayan', sizeMb: 63 },
  },
  ja: {
    code: 'ja',
    label: 'Japanese',
    nativeName: '日本語',
    bcp47: 'ja-JP',
    whisperLanguage: 'japanese',
    nonLatinScript: true,
  },
  ko: {
    code: 'ko',
    label: 'Korean',
    nativeName: '한국어',
    bcp47: 'ko-KR',
    whisperLanguage: 'korean',
    nonLatinScript: true,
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
    nonLatinScript: true,
    piperVoice: { id: 'ar_JO-kareem-medium', label: 'Piper Kareem', sizeMb: 63 },
  },
  th: {
    code: 'th',
    label: 'Thai',
    nativeName: 'ไทย',
    bcp47: 'th-TH',
    whisperLanguage: 'thai',
    nonLatinScript: true,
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

export const LANGUAGE_LABELS: Readonly<Record<LanguageCode, string>> = {
  en: 'English',
  sl: 'Slovenian',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  nl: 'Dutch',
  pl: 'Polish',
  el: 'Greek',
  cs: 'Czech',
  sk: 'Slovak',
  hu: 'Hungarian',
  ro: 'Romanian',
  sv: 'Swedish',
  da: 'Danish',
  fi: 'Finnish',
  hr: 'Croatian',
  ca: 'Catalan',
  no: 'Norwegian',
  is: 'Icelandic',
  sr: 'Serbian',
  uk: 'Ukrainian',
  ru: 'Russian',
  zh: 'Chinese',
  ja: 'Japanese',
  ko: 'Korean',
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
