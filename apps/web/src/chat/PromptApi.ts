import {
  buildTranslatorSystemPrompt,
  toTranslationEventStream,
  type ChatRequest,
  type ChatStreamEvent,
  type ChatTurn,
} from '@simple-ai-translate/protocol'
import { Effect, Schema, Stream } from 'effect'

export type PromptAvailability = 'unavailable' | 'downloadable' | 'downloading' | 'available'

export type PromptRole = 'system' | 'user' | 'assistant'

export type PromptContentPart =
  | { readonly type: 'text'; readonly value: string }
  | { readonly type: 'image'; readonly value: Blob }
  | { readonly type: 'audio'; readonly value: Blob }

export interface PromptMessage {
  readonly role: PromptRole
  readonly content: string | ReadonlyArray<PromptContentPart>
}

export interface PromptModality {
  readonly type: 'text' | 'image' | 'audio'
  readonly languages?: ReadonlyArray<string>
}

export interface PromptApiOptions {
  readonly expectedInputs?: ReadonlyArray<PromptModality>
  readonly expectedOutputs?: ReadonlyArray<PromptModality>
}

export interface PromptCreateOptions extends PromptApiOptions {
  readonly initialPrompts?: ReadonlyArray<PromptMessage>
  readonly signal?: AbortSignal
}

export interface PromptSession {
  readonly prompt?: (
    input: string | ReadonlyArray<PromptMessage>,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<string>
  readonly promptStreaming: (
    input: string | ReadonlyArray<PromptMessage>,
    options?: { readonly signal?: AbortSignal },
  ) => ReadableStream<string>
  readonly destroy: () => void
  readonly clone?: (options?: { readonly signal?: AbortSignal }) => Promise<PromptSession>
  readonly append?: (
    prompts: ReadonlyArray<PromptMessage>,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<void>
}

export interface PromptApi {
  readonly availability: (options?: PromptApiOptions) => Promise<PromptAvailability>
  readonly create: (options?: PromptCreateOptions) => Promise<PromptSession>
}

export class LocalModelUnavailable extends Schema.TaggedError<LocalModelUnavailable>()('LocalModelUnavailable', {
  reason: Schema.String,
}) {}

const TEXT_OPTIONS: PromptApiOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}

const MULTIMODAL_OPTIONS: PromptApiOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'image' }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}

const AUDIO_OPTIONS: PromptApiOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'audio' }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}

export const supportsLocalAudioPrompt = async (api: PromptApi | undefined): Promise<boolean> => {
  if (api === undefined) return false
  try {
    return (await api.availability(AUDIO_OPTIONS)) === 'available'
  } catch {
    return false
  }
}

export const transcribeAudioWithPromptApi = async (
  api: PromptApi,
  audioBlob: Blob,
  languageLabel: string,
): Promise<string> => {
  const session = await api.create(AUDIO_OPTIONS)
  try {
    const promptMessages: ReadonlyArray<PromptMessage> = [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            value: `Transcribe this spoken ${languageLabel} audio accurately as plain text. Return ONLY the spoken words with no quotes or explanation.`,
          },
          { type: 'audio', value: audioBlob },
        ],
      },
    ]
    if (session.prompt !== undefined) {
      return (await session.prompt(promptMessages)).trim()
    }
    const reader = session.promptStreaming(promptMessages).getReader()
    const chunks: string[] = []
    for (;;) {
      const next = await reader.read()
      if (next.done) break
      chunks.push(next.value)
    }
    return chunks.join('').trim()
  } finally {
    session.destroy()
  }
}

const isPromptApi = (value: unknown): value is PromptApi =>
  (typeof value === 'function' || (typeof value === 'object' && value !== null)) &&
  'create' in value &&
  typeof value.create === 'function' &&
  'availability' in value &&
  typeof value.availability === 'function'

export const browserPromptApi = (): PromptApi | undefined => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'LanguageModel')
  const candidate: unknown = descriptor?.value
  return isPromptApi(candidate) ? candidate : undefined
}

const PRIMED_LIMIT = 4
const primedByApi = new WeakMap<PromptApi, Map<string, Promise<PromptSession>>>()

const primedSession = (api: PromptApi, systemPrompt: string): Promise<PromptSession> => {
  let primed = primedByApi.get(api)
  if (primed === undefined) {
    primed = new Map()
    primedByApi.set(api, primed)
  }
  const existing = primed.get(systemPrompt)
  if (existing !== undefined) return existing
  const created = api.create({
    ...TEXT_OPTIONS,
    initialPrompts: [{ role: 'system', content: systemPrompt }],
  })
  primed.set(systemPrompt, created)
  created.catch(() => primed.delete(systemPrompt))
  const [oldest] = primed
  if (primed.size > PRIMED_LIMIT && oldest !== undefined) {
    primed.delete(oldest[0])
    oldest[1].then((session) => session.destroy()).catch(() => undefined)
  }
  return created
}

export const primePromptSession = (api: PromptApi, systemPrompt: string): Effect.Effect<void> =>
  Effect.tryPromise({
    try: async () => {
      const state = await api.availability(TEXT_OPTIONS)
      if (state !== 'available') return
      await primedSession(api, systemPrompt)
    },
    catch: () => undefined,
  }).pipe(Effect.ignore)

export const checkPromptAvailability = (api: PromptApi | undefined): Effect.Effect<PromptAvailability> =>
  api === undefined
    ? Effect.succeed('unavailable')
    : Effect.tryPromise({
        try: () => api.availability(TEXT_OPTIONS),
        catch: () => 'unavailable' as const,
      }).pipe(Effect.catch(() => Effect.succeed('unavailable' as const)))

export const enablePromptApi = (api: PromptApi | undefined): Effect.Effect<boolean> =>
  api === undefined
    ? Effect.succeed(false)
    : Effect.tryPromise({
        try: async () => {
          const session = await api.create(TEXT_OPTIONS)
          session.destroy()
          return true
        },
        catch: () => false,
      }).pipe(Effect.catch(() => Effect.succeed(false)))

const dataUrlToBlob = (dataUrl: string): Blob => {
  const comma = dataUrl.indexOf(',')
  const header = dataUrl.slice(0, comma)
  const mimeMatch = /^data:([^;]+);base64$/u.exec(header)
  const mimeType = mimeMatch?.[1] ?? 'image/jpeg'
  const binary = atob(dataUrl.slice(comma + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mimeType })
}

const toPromptMessage = (turn: ChatTurn): PromptMessage => {
  if (turn.role === 'assistant' || turn.images.length === 0) {
    return { role: turn.role, content: turn.text }
  }
  const parts: PromptContentPart[] = [
    { type: 'text', value: turn.text.trim().length > 0 ? turn.text : 'Translate all visible text in this image.' },
    ...turn.images.map((image): PromptContentPart => ({ type: 'image', value: dataUrlToBlob(image.dataUrl) })),
  ]
  return { role: 'user', content: parts }
}

const openSessionForRequest = async (
  api: PromptApi,
  systemPrompt: string,
  history: ReadonlyArray<PromptMessage>,
  hasImages: boolean,
  signal: AbortSignal,
): Promise<PromptSession> => {
  if (hasImages) {
    return api.create({
      ...MULTIMODAL_OPTIONS,
      initialPrompts: [{ role: 'system', content: systemPrompt }, ...history],
      signal,
    })
  }
  const primed = await primedSession(api, systemPrompt)
  if (primed.clone !== undefined && primed.append !== undefined) {
    const cloned = await primed.clone({ signal })
    if (history.length > 0 && cloned.append !== undefined) await cloned.append(history, { signal })
    return cloned
  }
  return api.create({
    ...TEXT_OPTIONS,
    initialPrompts: [{ role: 'system', content: systemPrompt }, ...history],
    signal,
  })
}

export const streamWithPromptApi = (
  api: PromptApi | undefined,
  request: ChatRequest,
): Stream.Stream<ChatStreamEvent, LocalModelUnavailable> =>
  Stream.unwrap(
    Effect.gen(function* () {
      if (api === undefined) {
        return yield* new LocalModelUnavailable({ reason: 'Browser Prompt API is not present.' })
      }
      const hasImages = request.messages.some((turn) => turn.images.length > 0)
      const options = hasImages ? MULTIMODAL_OPTIONS : TEXT_OPTIONS
      const state = yield* Effect.tryPromise({
        try: () => api.availability(options),
        catch: () => new LocalModelUnavailable({ reason: 'Could not query on-device model availability.' }),
      })
      if (state !== 'available') {
        return yield* new LocalModelUnavailable({ reason: `On-device model state is ${state}.` })
      }
      const allTurns = request.messages.map(toPromptMessage)
      const last = allTurns.at(-1)
      if (last === undefined) {
        return yield* new LocalModelUnavailable({ reason: 'No message to translate.' })
      }
      const history = allTurns.slice(0, -1)
      const systemPrompt = buildTranslatorSystemPrompt(request)
      const session = yield* Effect.tryPromise({
        try: (signal) => openSessionForRequest(api, systemPrompt, history, hasImages, signal),
        catch: () => new LocalModelUnavailable({ reason: 'Could not initialize on-device model session.' }),
      })
      const input: string | ReadonlyArray<PromptMessage> = typeof last.content === 'string' ? last.content : [last]
      const readable = yield* Effect.try({
        try: () => session.promptStreaming(input),
        catch: () => {
          session.destroy()
          return new LocalModelUnavailable({ reason: 'On-device model could not stream this request.' })
        },
      })
      const deltas = Stream.fromReadableStream({
        evaluate: () => readable,
        onError: () => new LocalModelUnavailable({ reason: 'On-device stream interrupted.' }),
      })
      return toTranslationEventStream(deltas, {
        model: 'gemini-nano',
        source: 'local',
        fallbackLanguage: request.targetLanguage,
      }).pipe(Stream.ensuring(Effect.sync(() => session.destroy())))
    }),
  )
