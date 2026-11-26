import { LANGUAGES, type LanguageCode } from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Option, Schema } from 'effect'

export const TtsEngineKind = Schema.Literals(['kokoro-webgpu', 'kokoro-wasm', 'browser-speech'])
export type TtsEngineKind = typeof TtsEngineKind.Type

export class TtsFailure extends Schema.TaggedError<TtsFailure>()('TtsFailure', {
  reason: Schema.String,
}) {}

export interface SpeakRequest {
  readonly text: string
  readonly language: LanguageCode
}

export interface SpeakOutcome {
  readonly engine: TtsEngineKind
}

export interface SpeechSynthesizerService {
  readonly warmupKokoro: () => Effect.Effect<void>
  readonly speak: (request: SpeakRequest) => Effect.Effect<SpeakOutcome, TtsFailure>
  readonly stop: () => Effect.Effect<void>
}

interface WorkerAudioPayload {
  readonly id: string
  readonly backend: 'webgpu' | 'wasm'
  readonly sampleRate: number
  readonly samples: Float32Array
}

const WorkerAudioMeta = Schema.TaggedStruct('Audio', {
  id: Schema.String,
  backend: Schema.Literals(['webgpu', 'wasm']),
  sampleRate: Schema.Number,
})
const decodeAudioMeta = Schema.decodeUnknownOption(WorkerAudioMeta)

const WorkerErrorEvent = Schema.TaggedStruct('Error', {
  id: Schema.String,
  message: Schema.String,
})
const decodeWorkerError = Schema.decodeUnknownOption(WorkerErrorEvent)

const extractAudioPayload = (value: unknown): WorkerAudioPayload | undefined => {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('samples' in value) ||
    !(value.samples instanceof Float32Array)
  ) {
    return undefined
  }
  const meta = decodeAudioMeta(value)
  if (Option.isNone(meta)) return undefined
  return {
    id: meta.value.id,
    backend: meta.value.backend,
    sampleRate: meta.value.sampleRate,
    samples: value.samples,
  }
}

const playSamples = (samples: Float32Array, sampleRate: number, onSource: (source: AudioBufferSourceNode) => void) =>
  new Promise<void>((resolve, reject) => {
    const context = new AudioContext({ sampleRate })
    const buffer = context.createBuffer(1, samples.length, sampleRate)
    buffer.copyToChannel(new Float32Array(samples), 0)
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    onSource(source)
    source.addEventListener(
      'ended',
      () => {
        context
          .close()
          .then(() => resolve())
          .catch(() => resolve())
      },
      { once: true },
    )
    try {
      source.start()
    } catch (error) {
      const failure = error instanceof Error ? error : new Error('Audio playback failed.')
      context
        .close()
        .then(() => reject(failure))
        .catch(() => reject(failure))
    }
  })

const speakWithBrowser = (text: string, bcp47: string): Promise<void> =>
  new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      reject(new Error('Browser speech synthesis is unavailable.'))
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = bcp47
    const voices = window.speechSynthesis.getVoices()
    const match =
      voices.find((voice) => voice.lang.toLowerCase() === bcp47.toLowerCase()) ??
      voices.find((voice) => voice.lang.toLowerCase().startsWith(bcp47.slice(0, 2).toLowerCase()))
    if (match !== undefined) utterance.voice = match
    utterance.addEventListener('end', () => resolve(), { once: true })
    utterance.addEventListener('error', () => reject(new Error('Browser speech synthesis failed.')), { once: true })
    window.speechSynthesis.speak(utterance)
  })

const makeBrowserSynthesizer = (): SpeechSynthesizerService => {
  let worker: Worker | undefined
  let activeSource: AudioBufferSourceNode | undefined
  let sequence = 0

  const ensureWorker = (): Worker => {
    worker ??= new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' })
    return worker
  }

  const stopPlayback = () => {
    if (activeSource !== undefined) {
      try {
        activeSource.stop()
      } catch {
        activeSource = undefined
      }
      activeSource = undefined
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  const runKokoro = (text: string, voice: 'af_heart' | 'bf_emma'): Promise<SpeakOutcome> =>
    new Promise((resolve, reject) => {
      const instance = ensureWorker()
      sequence += 1
      const id = `tts-${String(sequence)}`
      const handleMessage = (event: MessageEvent<unknown>) => {
        const audio = extractAudioPayload(event.data)
        if (audio !== undefined && audio.id === id) {
          instance.removeEventListener('message', handleMessage)
          const engine: TtsEngineKind = audio.backend === 'webgpu' ? 'kokoro-webgpu' : 'kokoro-wasm'
          playSamples(audio.samples, audio.sampleRate, (source) => {
            activeSource = source
          })
            .then(() => resolve({ engine }))
            .catch(reject)
          return
        }
        const err = decodeWorkerError(event.data)
        if (Option.isSome(err) && err.value.id === id) {
          instance.removeEventListener('message', handleMessage)
          reject(new Error(err.value.message))
        }
      }
      instance.addEventListener('message', handleMessage)
      instance.postMessage({ _tag: 'Synthesize', id, text, voice }, [])
    })

  return {
    warmupKokoro: () =>
      Effect.sync(() => {
        if (typeof Worker === 'undefined') return
        ensureWorker().postMessage({ _tag: 'Warmup' }, [])
      }),
    stop: () => Effect.sync(stopPlayback),
    speak: ({ text, language }) =>
      Effect.tryPromise({
        try: async () => {
          const clean = text.trim()
          if (clean.length === 0) return { engine: 'browser-speech' as const }
          stopPlayback()
          const info = LANGUAGES[language]
          if (info.kokoroVoice !== undefined && typeof Worker !== 'undefined') {
            try {
              return await runKokoro(clean, info.kokoroVoice)
            } catch {
              await speakWithBrowser(clean, info.bcp47)
              return { engine: 'browser-speech' as const }
            }
          }
          await speakWithBrowser(clean, info.bcp47)
          return { engine: 'browser-speech' as const }
        },
        catch: (error) =>
          new TtsFailure({ reason: error instanceof Error ? error.message : 'Could not speak translation.' }),
      }),
  }
}

export class SpeechSynthesizer extends Context.Service<SpeechSynthesizer, SpeechSynthesizerService>()(
  '@simple-ai-translate/web/SpeechSynthesizer',
) {
  static readonly layerBrowser = Layer.sync(SpeechSynthesizer, makeBrowserSynthesizer)

  static readonly layerTest = (spoken: Array<SpeakRequest> = []) =>
    Layer.succeed(
      SpeechSynthesizer,
      SpeechSynthesizer.of({
        warmupKokoro: () => Effect.void,
        stop: () => Effect.void,
        speak: (request) =>
          Effect.sync(() => {
            spoken.push(request)
            const engine: TtsEngineKind =
              LANGUAGES[request.language].kokoroVoice !== undefined ? 'kokoro-webgpu' : 'browser-speech'
            return { engine }
          }),
      }),
    )
}
