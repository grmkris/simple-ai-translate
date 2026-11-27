import { Context, Effect, Layer, Schema } from 'effect'
import {
  browserPromptApi,
  supportsLocalAudioPrompt,
  transcribeAudioWithPromptApi,
  type PromptApi,
} from '../chat/PromptApi.ts'

export const VoiceEngineKind = Schema.Literals(['local-audio', 'browser-speech'])
export type VoiceEngineKind = typeof VoiceEngineKind.Type

export const VoiceTranscription = Schema.Struct({
  transcript: Schema.String,
  engine: VoiceEngineKind,
})
export type VoiceTranscription = typeof VoiceTranscription.Type

export class SpeechInputFailure extends Schema.TaggedError<SpeechInputFailure>()('SpeechInputFailure', {
  reason: Schema.String,
}) {}

export interface HoldVoiceOptions {
  readonly bcp47: string
  readonly languageLabel: string
}

export interface SpeechInputService {
  readonly isSupported: () => Effect.Effect<boolean>
  readonly startHold: (options: HoldVoiceOptions) => Effect.Effect<void, SpeechInputFailure>
  readonly releaseAndTranscribe: () => Effect.Effect<VoiceTranscription, SpeechInputFailure>
  readonly cancel: () => Effect.Effect<void>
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
  addEventListener(type: 'result', listener: (event: SpeechRecognitionEventLike) => void): void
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

const hasMediaRecorder = (): boolean =>
  typeof MediaRecorder !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  'mediaDevices' in navigator &&
  typeof navigator.mediaDevices.getUserMedia === 'function'

interface ActiveAudioRecording {
  readonly kind: 'local-audio'
  readonly api: PromptApi
  readonly recorder: MediaRecorder
  readonly stream: MediaStream
  readonly chunks: Array<Blob>
  readonly languageLabel: string
}

interface ActiveSpeechRecognition {
  readonly kind: 'browser-speech'
  readonly recognition: SpeechRecognitionInstance
  transcript: string
  ended: boolean
  errorReason: string | undefined
}

type ActiveSession = ActiveAudioRecording | ActiveSpeechRecognition

const stopTracks = (stream: MediaStream) => {
  for (const track of stream.getTracks()) track.stop()
}

const extractTranscript = (event: SpeechRecognitionEventLike): string => {
  const parts: string[] = []
  for (let i = 0; i < event.results.length; i += 1) {
    const text = event.results[i]?.[0]?.transcript
    if (text !== undefined && text.trim().length > 0) parts.push(text.trim())
  }
  return parts.join(' ').trim()
}

const startLocalAudioSession = async (api: PromptApi, languageLabel: string): Promise<ActiveAudioRecording> => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const recorder = new MediaRecorder(stream)
  const chunks: Array<Blob> = []
  recorder.addEventListener('dataavailable', (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  })
  recorder.start()
  return { kind: 'local-audio', api, recorder, stream, chunks, languageLabel }
}

const startSpeechRecognitionSession = (bcp47: string): ActiveSpeechRecognition => {
  const Recognition = recognitionConstructor()
  if (Recognition === undefined) {
    throw new Error('Voice input is not supported in this browser.')
  }
  const recognition = new Recognition()
  recognition.lang = bcp47
  recognition.interimResults = true
  recognition.continuous = true
  recognition.maxAlternatives = 1
  const session: ActiveSpeechRecognition = {
    kind: 'browser-speech',
    recognition,
    transcript: '',
    ended: false,
    errorReason: undefined,
  }
  recognition.addEventListener('result', (event) => {
    const text = extractTranscript(event)
    if (text.length > 0) session.transcript = text
  })
  recognition.addEventListener(
    'error',
    (event) => {
      session.errorReason = event.error === 'not-allowed' ? 'Microphone access denied.' : 'Could not hear speech.'
    },
    { once: true },
  )
  recognition.addEventListener(
    'end',
    () => {
      session.ended = true
    },
    { once: true },
  )
  recognition.start()
  return session
}

const finishLocalAudioSession = (session: ActiveAudioRecording): Promise<VoiceTranscription> =>
  new Promise((resolve, reject) => {
    const transcribe = () => {
      stopTracks(session.stream)
      const mimeType = session.recorder.mimeType || 'audio/webm'
      const blob = new Blob(session.chunks, { type: mimeType })
      if (blob.size === 0) {
        resolve({ transcript: '', engine: 'local-audio' })
        return
      }
      transcribeAudioWithPromptApi(session.api, blob, session.languageLabel)
        .then((transcript) => resolve({ transcript, engine: 'local-audio' }))
        .catch((error: unknown) =>
          reject(error instanceof Error ? error : new Error('On-device audio transcription failed.')),
        )
    }
    if (session.recorder.state === 'inactive') {
      transcribe()
      return
    }
    session.recorder.addEventListener('stop', transcribe, { once: true })
    session.recorder.stop()
  })

const finishSpeechSession = (session: ActiveSpeechRecognition): Promise<VoiceTranscription> =>
  new Promise((resolve, reject) => {
    const finalize = () => {
      if (session.transcript.length === 0 && session.errorReason !== undefined) {
        reject(new Error(session.errorReason))
        return
      }
      resolve({ transcript: session.transcript, engine: 'browser-speech' })
    }
    if (session.ended) {
      finalize()
      return
    }
    session.recognition.addEventListener('end', finalize, { once: true })
    session.recognition.stop()
  })

const makeBrowserSpeechInput = (getApi: () => PromptApi | undefined): SpeechInputService => {
  let active: ActiveSession | undefined

  const abortActive = () => {
    if (active === undefined) return
    const current = active
    active = undefined
    if (current.kind === 'local-audio') {
      if (current.recorder.state !== 'inactive') current.recorder.stop()
      stopTracks(current.stream)
    } else {
      current.recognition.abort()
    }
  }

  return {
    isSupported: () =>
      Effect.promise(async () => {
        if (recognitionConstructor() !== undefined) return true
        return hasMediaRecorder() && (await supportsLocalAudioPrompt(getApi()))
      }),
    cancel: () => Effect.sync(abortActive),
    startHold: ({ bcp47, languageLabel }) =>
      Effect.tryPromise({
        try: async () => {
          abortActive()
          const api = getApi()
          if (api !== undefined && hasMediaRecorder() && (await supportsLocalAudioPrompt(api))) {
            active = await startLocalAudioSession(api, languageLabel)
            return
          }
          active = startSpeechRecognitionSession(bcp47)
        },
        catch: (error) =>
          new SpeechInputFailure({ reason: error instanceof Error ? error.message : 'Could not start microphone.' }),
      }),
    releaseAndTranscribe: () =>
      Effect.tryPromise({
        try: async () => {
          const current = active
          active = undefined
          if (current === undefined) return { transcript: '', engine: 'browser-speech' as const }
          return current.kind === 'local-audio'
            ? await finishLocalAudioSession(current)
            : await finishSpeechSession(current)
        },
        catch: (error) =>
          new SpeechInputFailure({ reason: error instanceof Error ? error.message : 'Voice transcription failed.' }),
      }),
  }
}

export class SpeechInput extends Context.Service<SpeechInput, SpeechInputService>()(
  '@simple-ai-translate/web/SpeechInput',
) {
  static readonly layerBrowser = Layer.sync(SpeechInput, () => makeBrowserSpeechInput(browserPromptApi))

  static readonly layerTest = (
    transcript = 'Where is the nearest pharmacy?',
    supported = true,
    engine: VoiceEngineKind = 'local-audio',
  ) =>
    Layer.succeed(
      SpeechInput,
      SpeechInput.of({
        isSupported: () => Effect.succeed(supported),
        startHold: () => Effect.void,
        releaseAndTranscribe: () => Effect.succeed({ transcript, engine }),
        cancel: () => Effect.void,
      }),
    )
}
