import { Context, Effect, Layer, Schema } from 'effect'

export class SpeechInputFailure extends Schema.TaggedError<SpeechInputFailure>()('SpeechInputFailure', {
  reason: Schema.String,
}) {}

export interface SpeechInputService {
  readonly isSupported: () => Effect.Effect<boolean>
  readonly listen: (bcp47: string) => Effect.Effect<string, SpeechInputFailure>
  readonly stop: () => Effect.Effect<void>
}

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string
}

interface SpeechRecognitionResultLike {
  readonly [index: number]: SpeechRecognitionAlternativeLike | undefined
}

interface SpeechRecognitionEventLike {
  readonly results: {
    readonly length: number
    readonly [index: number]: SpeechRecognitionResultLike | undefined
  }
}

interface SpeechRecognitionErrorEventLike {
  readonly error?: string
}

interface SpeechRecognitionInstance {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  addEventListener(
    type: 'result',
    listener: (event: SpeechRecognitionEventLike) => void,
    options?: { once?: boolean },
  ): void
  addEventListener(
    type: 'error',
    listener: (event: SpeechRecognitionErrorEventLike) => void,
    options?: { once?: boolean },
  ): void
  addEventListener(type: 'end', listener: () => void, options?: { once?: boolean }): void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

const isRecognitionConstructor = (value: unknown): value is SpeechRecognitionConstructor => typeof value === 'function'

const recognitionConstructor = (): SpeechRecognitionConstructor | undefined => {
  const standard: unknown = Object.getOwnPropertyDescriptor(globalThis, 'SpeechRecognition')?.value
  if (isRecognitionConstructor(standard)) return standard
  const prefixed: unknown = Object.getOwnPropertyDescriptor(globalThis, 'webkitSpeechRecognition')?.value
  return isRecognitionConstructor(prefixed) ? prefixed : undefined
}

const makeBrowserSpeechInput = (): SpeechInputService => {
  let active: SpeechRecognitionInstance | undefined

  const stopActive = () => {
    if (active !== undefined) {
      try {
        active.stop()
      } catch {
        active = undefined
      }
      active = undefined
    }
  }

  return {
    isSupported: () => Effect.sync(() => recognitionConstructor() !== undefined),
    stop: () => Effect.sync(stopActive),
    listen: (bcp47) =>
      Effect.tryPromise({
        try: () =>
          new Promise<string>((resolve, reject) => {
            const Recognition = recognitionConstructor()
            if (Recognition === undefined) {
              reject(new Error('Voice dictation is not supported in this browser.'))
              return
            }
            stopActive()
            const recognition = new Recognition()
            active = recognition
            recognition.lang = bcp47
            recognition.interimResults = false
            recognition.continuous = false
            recognition.maxAlternatives = 1
            let transcript = ''
            let settled = false
            recognition.addEventListener(
              'result',
              (event) => {
                const parts: string[] = []
                for (let i = 0; i < event.results.length; i += 1) {
                  const text = event.results[i]?.[0]?.transcript
                  if (text !== undefined && text.trim().length > 0) parts.push(text.trim())
                }
                transcript = parts.join(' ').trim()
              },
              { once: true },
            )
            recognition.addEventListener(
              'error',
              (event) => {
                if (settled) return
                settled = true
                active = undefined
                reject(
                  new Error(event.error === 'not-allowed' ? 'Microphone access denied.' : 'Could not hear speech.'),
                )
              },
              { once: true },
            )
            recognition.addEventListener(
              'end',
              () => {
                if (settled) return
                settled = true
                active = undefined
                resolve(transcript)
              },
              { once: true },
            )
            recognition.start()
          }),
        catch: (error) =>
          new SpeechInputFailure({ reason: error instanceof Error ? error.message : 'Voice input failed.' }),
      }),
  }
}

export class SpeechInput extends Context.Service<SpeechInput, SpeechInputService>()(
  '@simple-ai-translate/web/SpeechInput',
) {
  static readonly layerBrowser = Layer.sync(SpeechInput, makeBrowserSpeechInput)

  static readonly layerTest = (transcript = 'Where is the nearest pharmacy?', supported = true) =>
    Layer.succeed(
      SpeechInput,
      SpeechInput.of({
        isSupported: () => Effect.succeed(supported),
        stop: () => Effect.void,
        listen: () => Effect.succeed(transcript),
      }),
    )
}
