import { Option, Schema, Stream } from 'effect'
import { LanguageCode } from './Language.ts'

export const MAX_MESSAGE_CHARS = 8_000
export const MAX_IMAGES_PER_MESSAGE = 4
export const MAX_IMAGE_DATA_URL_CHARS = 6_000_000
export const MAX_EXTRA_TARGET_LANGUAGES = 2

export const ChatMode = Schema.Literals(['instant', 'deep'])
export type ChatMode = typeof ChatMode.Type

export const ChatIntent = Schema.Literals(['translate', 'draft', 'auto'])
export type ChatIntent = typeof ChatIntent.Type

export const TranslationSource = Schema.Literals(['local', 'cloud'])
export type TranslationSource = typeof TranslationSource.Type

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
  extraTargetLanguages: Schema.optionalKey(
    Schema.Array(LanguageCode).check(Schema.isMaxLength(MAX_EXTRA_TARGET_LANGUAGES)),
  ),
  mode: ChatMode,
  intent: Schema.optionalKey(ChatIntent),
})
export type ChatRequest = typeof ChatRequest.Type

export const ChatStreamDelta = Schema.TaggedStruct('Delta', {
  text: Schema.String,
})

export const ChatStreamDone = Schema.TaggedStruct('Done', {
  model: Schema.String,
  source: TranslationSource,
  speakText: Schema.String,
  pronunciation: Schema.String,
  speakLanguage: LanguageCode,
})

export const ChatStreamError = Schema.TaggedStruct('Error', {
  message: Schema.String,
})

export const ChatStreamEvent = Schema.Union([ChatStreamDelta, ChatStreamDone, ChatStreamError])
export type ChatStreamEvent = typeof ChatStreamEvent.Type

export interface TranslationParts {
  readonly primary: string
  readonly pronunciation: string
  readonly note: string
  readonly speakLanguage: LanguageCode
}

const decodeLanguageCode = Schema.decodeUnknownOption(LanguageCode)
const LANG_LINE_PATTERN = /(?:^|\r?\n)lang:\s*([a-z]{2})\s*$/iu
const PRONUNCIATION_SEP = /\r?\n~~~+\r?\n/u
const NOTE_SEP = /\r?\n---+\r?\n/u
const MULTI_LANG_HEADER = /(?:^|\r?\n)===([a-z]{2})\r?\n/giu
const INLINE_TILDE_LINE = /^\s*~~~+\s*(.*?)\s*(?:~~~+)?\s*$/u
const INLINE_DASH_LINE = /^\s*---+\s*(.*?)\s*(?:---+)?\s*$/u

const stripEdgeDelimiters = (value: string): string =>
  value
    .replace(/^(?:~~~+|---+)\s*/u, '')
    .replace(/\s*(?:~~~+|---+)$/u, '')
    .trim()

export const allTargetLanguagesOf = (
  request: Pick<ChatRequest, 'targetLanguage' | 'extraTargetLanguages'>,
): ReadonlyArray<LanguageCode> => {
  const seen = new Set<LanguageCode>([request.targetLanguage])
  for (const extra of request.extraTargetLanguages ?? []) {
    seen.add(extra)
  }
  return [...seen]
}

const pushNonEmpty = (target: string[], value: string) => {
  if (value.length > 0) target.push(value)
}

const classifyInlineLine = (
  line: string,
  inNoteBlock: boolean,
): { readonly bucket: 'primary' | 'pronunciation' | 'note'; readonly text: string; readonly nextNote: boolean } => {
  if (inNoteBlock) return { bucket: 'note', text: stripEdgeDelimiters(line), nextNote: true }
  const tilde = INLINE_TILDE_LINE.exec(line)
  if (tilde !== null) return { bucket: 'pronunciation', text: stripEdgeDelimiters(tilde[1] ?? ''), nextNote: false }
  const dash = INLINE_DASH_LINE.exec(line)
  if (dash !== null) {
    return { bucket: 'note', text: stripEdgeDelimiters(dash[1] ?? ''), nextNote: !/---+\s*$/u.test(line) }
  }
  return { bucket: 'primary', text: line, nextNote: false }
}

const parseInlineFallback = (
  primaryBlock: string,
  existingPronunciation: string,
  existingNote: string,
): { readonly primary: string; readonly pronunciation: string; readonly note: string } => {
  const primaryLines: string[] = []
  const pronLines: string[] = existingPronunciation.length > 0 ? [existingPronunciation] : []
  const noteLines: string[] = existingNote.length > 0 ? [existingNote] : []
  let inNoteBlock = false

  for (const line of primaryBlock.split(/\r?\n/u)) {
    const classified = classifyInlineLine(line, inNoteBlock)
    inNoteBlock = classified.nextNote
    if (classified.bucket === 'primary') primaryLines.push(classified.text)
    else if (classified.bucket === 'pronunciation') pushNonEmpty(pronLines, classified.text)
    else pushNonEmpty(noteLines, classified.text)
  }

  return {
    primary: primaryLines.join('\n').trim(),
    pronunciation: pronLines.join(' ').trim(),
    note: noteLines.join('\n').trim(),
  }
}

export const parseTranslationParts = (raw: string, fallbackLanguage: LanguageCode): TranslationParts => {
  let body = raw
  let speakLanguage: LanguageCode = fallbackLanguage
  const langMatch = LANG_LINE_PATTERN.exec(body)
  if (langMatch !== null) {
    const parsedLang = decodeLanguageCode((langMatch[1] ?? '').toLowerCase())
    if (Option.isSome(parsedLang)) {
      speakLanguage = parsedLang.value
    }
    body = body.slice(0, langMatch.index)
  }

  let head = body
  let note = ''
  const noteMatch = NOTE_SEP.exec(body)
  if (noteMatch !== null) {
    head = body.slice(0, noteMatch.index)
    note = stripEdgeDelimiters(body.slice(noteMatch.index + noteMatch[0].length))
  }

  let primary = head.trim()
  let pronunciation = ''
  const pronMatch = PRONUNCIATION_SEP.exec(head)
  if (pronMatch !== null) {
    primary = head.slice(0, pronMatch.index).trim()
    pronunciation = stripEdgeDelimiters(head.slice(pronMatch.index + pronMatch[0].length))
  }

  const cleaned = parseInlineFallback(primary, pronunciation, note)
  return { ...cleaned, speakLanguage }
}

export const parseMultiTranslations = (
  raw: string,
  fallbackLanguage: LanguageCode,
): ReadonlyArray<TranslationParts> => {
  const matches = [...raw.matchAll(MULTI_LANG_HEADER)]
  if (matches.length === 0) return [parseTranslationParts(raw, fallbackLanguage)]
  const sections: TranslationParts[] = []
  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i]
    if (current === undefined) continue
    const codeRaw = (current[1] ?? '').toLowerCase()
    const parsedCode = decodeLanguageCode(codeRaw)
    const sectionLanguage = Option.isSome(parsedCode) ? parsedCode.value : fallbackLanguage
    const start = current.index + current[0].length
    const next = matches[i + 1]
    const end = next === undefined ? raw.length : next.index
    const body = raw.slice(start, end).trim()
    if (body.length > 0) {
      sections.push(parseTranslationParts(body, sectionLanguage))
    }
  }
  return sections.length > 0 ? sections : [parseTranslationParts(raw, fallbackLanguage)]
}

export const toTranslationEventStream = <E, R>(
  deltas: Stream.Stream<string, E, R>,
  meta: {
    readonly model: string
    readonly source: TranslationSource
    readonly fallbackLanguage: LanguageCode
  },
): Stream.Stream<ChatStreamEvent, E, R> =>
  Stream.suspend(() => {
    const buffer: string[] = []
    return deltas.pipe(
      Stream.filter((delta) => delta.length > 0),
      Stream.map((delta): ChatStreamEvent => {
        buffer.push(delta)
        return { _tag: 'Delta', text: delta }
      }),
      Stream.concat(
        Stream.suspend(() => {
          const first = parseMultiTranslations(buffer.join(''), meta.fallbackLanguage)[0]
          const parts = first ?? parseTranslationParts(buffer.join(''), meta.fallbackLanguage)
          return Stream.succeed<ChatStreamEvent>({
            _tag: 'Done',
            model: meta.model,
            source: meta.source,
            speakText: parts.primary,
            pronunciation: parts.pronunciation,
            speakLanguage: parts.speakLanguage,
          })
        }),
      ),
    )
  })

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
