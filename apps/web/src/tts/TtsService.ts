import { LANGUAGES, type LanguageCode } from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Schema } from 'effect'

export class TtsFailure extends Schema.TaggedError<TtsFailure>()('TtsFailure', {
  reason: Schema.String,
}) {}

export interface SpeakRequest {
  readonly text: string
  readonly language: LanguageCode
}

export interface SpeechSynthesizerService {
  readonly speak: (request: SpeakRequest) => Effect.Effect<void, TtsFailure>
  readonly stop: () => Effect.Effect<void>
}

const stopBrowserSpeech = () => {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
}

const speakWithBrowser = (text: string, bcp47: string): Promise<void> =>
  new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      reject(new Error('Device speech synthesis is unavailable in this browser.'))
      return
    }
    const clean = text.trim()
    if (clean.length === 0) {
      resolve()
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(clean)
    utterance.lang = bcp47
    const voices = window.speechSynthesis.getVoices()
    const match =
      voices.find((voice) => voice.lang.toLowerCase() === bcp47.toLowerCase()) ??
      voices.find((voice) => voice.lang.toLowerCase().startsWith(bcp47.slice(0, 2).toLowerCase()))
    if (match !== undefined) utterance.voice = match
    utterance.addEventListener('end', () => resolve(), { once: true })
    utterance.addEventListener('error', () => reject(new Error('Could not speak translation.')), { once: true })
    window.speechSynthesis.speak(utterance)
  })

export class SpeechSynthesizer extends Context.Service<SpeechSynthesizer, SpeechSynthesizerService>()(
  '@simple-ai-translate/web/SpeechSynthesizer',
) {
  static readonly layerBrowser = Layer.succeed(
    SpeechSynthesizer,
    SpeechSynthesizer.of({
      speak: ({ text, language }) =>
        Effect.tryPromise({
          try: () => speakWithBrowser(text, LANGUAGES[language].bcp47),
          catch: (error) =>
            new TtsFailure({ reason: error instanceof Error ? error.message : 'Could not speak translation.' }),
        }),
      stop: () => Effect.sync(stopBrowserSpeech),
    }),
  )

  static readonly layerTest = (spoken: Array<SpeakRequest> = []) =>
    Layer.succeed(
      SpeechSynthesizer,
      SpeechSynthesizer.of({
        speak: (request) =>
          Effect.sync(() => {
            spoken.push(request)
          }),
        stop: () => Effect.void,
      }),
    )
}
