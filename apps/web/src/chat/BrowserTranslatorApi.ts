import {
  LANGUAGES,
  allTargetLanguagesOf,
  toTranslationEventStream,
  type ChatRequest,
  type ChatStreamEvent,
} from '@simple-ai-translate/protocol'
import { Effect, Schema, Stream } from 'effect'

export interface BrowserTranslatorInstance {
  readonly translate: (input: string, options?: { readonly signal?: AbortSignal }) => Promise<string>
  readonly destroy?: () => void
}

export interface BrowserTranslatorApi {
  readonly availability: (options: {
    readonly sourceLanguage: string
    readonly targetLanguage: string
  }) => Promise<string>
  readonly create: (options: {
    readonly sourceLanguage: string
    readonly targetLanguage: string
    readonly signal?: AbortSignal
  }) => Promise<BrowserTranslatorInstance>
}

export class BrowserTranslatorUnavailable extends Schema.TaggedError<BrowserTranslatorUnavailable>()(
  'BrowserTranslatorUnavailable',
  {
    reason: Schema.String,
  },
) {}

const isTranslatorApi = (value: unknown): value is BrowserTranslatorApi =>
  (typeof value === 'function' || (typeof value === 'object' && value !== null)) &&
  'availability' in value &&
  typeof value.availability === 'function' &&
  'create' in value &&
  typeof value.create === 'function'

export const browserTranslatorApi = (): BrowserTranslatorApi | undefined => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'Translator')
  const candidate: unknown = descriptor?.value
  return isTranslatorApi(candidate) ? candidate : undefined
}

const translateSinglePair = async (
  api: BrowserTranslatorApi,
  sourceLanguage: string,
  targetLanguage: string,
  text: string,
  signal: AbortSignal,
): Promise<string> => {
  const availability = await api.availability({ sourceLanguage, targetLanguage })
  if (availability !== 'available') {
    throw new Error(`Pair ${sourceLanguage}->${targetLanguage} is ${availability}`)
  }
  const translator = await api.create({ sourceLanguage, targetLanguage, signal })
  try {
    return (await translator.translate(text, { signal })).trim()
  } finally {
    translator.destroy?.()
  }
}

export const streamWithBrowserTranslator = (
  api: BrowserTranslatorApi | undefined,
  request: ChatRequest,
): Stream.Stream<ChatStreamEvent, BrowserTranslatorUnavailable> =>
  Stream.unwrap(
    Effect.gen(function* () {
      if (api === undefined || request.intent !== 'translate') {
        return yield* new BrowserTranslatorUnavailable({ reason: 'Browser Translator API not applicable.' })
      }
      const last = request.messages.at(-1)
      if (last === undefined || last.images.length > 0 || last.text.trim().length === 0) {
        return yield* new BrowserTranslatorUnavailable({ reason: 'Request requires multimodal or text input.' })
      }
      const targets = allTargetLanguagesOf(request)
      const needsScriptGuide = targets.some((code) => LANGUAGES[code].nonLatinScript === true)
      if (needsScriptGuide) {
        return yield* new BrowserTranslatorUnavailable({ reason: 'Non-Latin target needs pronunciation guide.' })
      }
      const text = last.text.trim()
      const output = yield* Effect.tryPromise({
        try: async (signal) => {
          if (targets.length === 1) {
            return translateSinglePair(api, request.nativeLanguage, request.targetLanguage, text, signal)
          }
          const parts = await Promise.all(
            targets.map(async (target) => {
              const translated = await translateSinglePair(api, request.nativeLanguage, target, text, signal)
              return `===${target}\n${translated}`
            }),
          )
          return parts.join('\n')
        },
        catch: () => new BrowserTranslatorUnavailable({ reason: 'Browser Translator API pair unavailable.' }),
      })
      return toTranslationEventStream(Stream.succeed(output), {
        model: 'browser-translator',
        source: 'local',
        fallbackLanguage: request.targetLanguage,
      })
    }),
  )
