import { Context, Effect, Layer, Option, Queue, Schema, Stream } from 'effect'
import {
  browserPromptApi,
  supportsLocalAudioPrompt,
  transcribeAudioWithPromptApi,
  type PromptApi,
} from '../chat/PromptApi.ts'
import { hasCacheEntry, requestWorker, sendWorkerAck } from '../workers/webgpu.ts'

export const VoiceEngineKind = Schema.Literals(['whisper-webgpu', 'whisper-wasm', 'local-audio', 'browser-speech'])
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
  readonly whisperLanguage: string
}

export interface SpeechInputService {
  readonly isSupported: () => Effect.Effect<boolean>
  readonly checkWhisperCached: () => Effect.Effect<boolean>
  readonly downloadWhisper: () => Effect.Effect<void, SpeechInputFailure>
  readonly removeWhisper: () => Effect.Effect<void, SpeechInputFailure>
  readonly interimStream: () => Stream.Stream<string>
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

const WhisperTranscriptEvent = Schema.TaggedStruct('Transcript', {
  id: Schema.String,
  text: Schema.String,
  backend: Schema.Literals(['webgpu', 'wasm']),
})
const decodeWhisperTranscript = Schema.decodeUnknownOption(WhisperTranscriptEvent)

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

interface ActiveWhisperRecording {
  readonly kind: 'whisper'
  readonly recorder: MediaRecorder
  readonly stream: MediaStream
  readonly chunks: Array<Blob>
  readonly whisperLanguage: string
  previewBusy: boolean
  cancelled: boolean
}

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

type ActiveSession = ActiveWhisperRecording | ActiveAudioRecording | ActiveSpeechRecognition

interface BrowserSpeechState {
  active: ActiveSession | undefined
  whisperWorker: Worker | undefined
  whisperCached: boolean
  sequence: number
  readonly interimListeners: Set<(text: string) => void>
}

const stopTracks = (stream: MediaStream) => {
  for (const track of stream.getTracks()) track.stop()
}

const emitInterim = (state: BrowserSpeechState, text: string) => {
  const clean = text.trim()
  if (clean.length === 0) return
  for (const listener of state.interimListeners) {
    listener(clean)
  }
}

const extractTranscript = (event: SpeechRecognitionEventLike): string => {
  const parts: string[] = []
  for (let i = 0; i < event.results.length; i += 1) {
    const text = event.results[i]?.[0]?.transcript
    if (text !== undefined && text.trim().length > 0) parts.push(text.trim())
  }
  return parts.join(' ').trim()
}

const nextVoiceId = (state: BrowserSpeechState, prefix: string): string => {
  state.sequence += 1
  return `${prefix}-${String(state.sequence)}`
}

const ensureWhisperWorker = (state: BrowserSpeechState): Worker => {
  state.whisperWorker ??= new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' })
  return state.whisperWorker
}

const runWhisperTranscribe = (
  worker: Worker,
  id: string,
  audio: Float32Array,
  language: string,
): Promise<VoiceTranscription> =>
  requestWorker(
    worker,
    id,
    { _tag: 'Transcribe', id, language, audio },
    (data) => {
      const transcript = decodeWhisperTranscript(data)
      if (Option.isNone(transcript) || transcript.value.id !== id) return undefined
      const engine: VoiceEngineKind = transcript.value.backend === 'webgpu' ? 'whisper-webgpu' : 'whisper-wasm'
      return { transcript: transcript.value.text, engine }
    },
    [audio.buffer],
  )

const decodeBlobToPcm16k = async (blob: Blob): Promise<Float32Array> => {
  const context = new AudioContext({ sampleRate: 16_000 })
  try {
    const arrayBuffer = await blob.arrayBuffer()
    const audioBuffer = await context.decodeAudioData(arrayBuffer)
    return new Float32Array(audioBuffer.getChannelData(0))
  } finally {
    await context.close().catch(() => undefined)
  }
}

const runWhisperPreview = async (state: BrowserSpeechState, session: ActiveWhisperRecording): Promise<void> => {
  if (session.previewBusy || session.cancelled || session.chunks.length === 0) return
  session.previewBusy = true
  try {
    const blob = new Blob([...session.chunks], { type: session.recorder.mimeType || 'audio/webm' })
    if (blob.size === 0) return
    const pcm = await decodeBlobToPcm16k(blob)
    if (session.cancelled) return
    const outcome = await runWhisperTranscribe(
      ensureWhisperWorker(state),
      nextVoiceId(state, 'stt-live'),
      pcm,
      session.whisperLanguage,
    )
    if (!session.cancelled && outcome.transcript.length > 0) {
      emitInterim(state, outcome.transcript)
    }
  } catch {
    return
  } finally {
    session.previewBusy = false
  }
}

const startRecorderStream = async (timesliceMs?: number) => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const recorder = new MediaRecorder(stream)
  const chunks: Array<Blob> = []
  recorder.addEventListener('dataavailable', (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  })
  if (timesliceMs !== undefined) {
    recorder.start(timesliceMs)
  } else {
    recorder.start()
  }
  return { stream, recorder, chunks }
}

const startWhisperSession = async (
  state: BrowserSpeechState,
  whisperLanguage: string,
): Promise<ActiveWhisperRecording> => {
  const recording = await startRecorderStream(1500)
  const session: ActiveWhisperRecording = {
    kind: 'whisper',
    ...recording,
    whisperLanguage,
    previewBusy: false,
    cancelled: false,
  }
  session.recorder.addEventListener('dataavailable', () => {
    runWhisperPreview(state, session).catch(() => undefined)
  })
  return session
}

const stopRecorderToBlob = (recorder: MediaRecorder, stream: MediaStream, chunks: ReadonlyArray<Blob>): Promise<Blob> =>
  new Promise((resolve) => {
    const finalize = () => {
      stopTracks(stream)
      resolve(new Blob([...chunks], { type: recorder.mimeType || 'audio/webm' }))
    }
    if (recorder.state === 'inactive') {
      finalize()
      return
    }
    recorder.addEventListener('stop', finalize, { once: true })
    recorder.stop()
  })

const startSpeechRecognitionSession = (state: BrowserSpeechState, bcp47: string): ActiveSpeechRecognition => {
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
    if (text.length > 0) {
      session.transcript = text
      emitInterim(state, text)
    }
  })
  recognition.addEventListener(
    'error',
    (event) => {
      session.errorReason =
        event.error === 'not-allowed'
          ? 'Microphone access denied.'
          : event.error === 'language-not-supported'
            ? 'Browser speech does not support this language — download Whisper in Models.'
            : 'Could not hear speech.'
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

const finishSpeechSession = (session: ActiveSpeechRecognition): Promise<VoiceTranscription> =>
  new Promise((resolve, reject) => {
    let settled = false
    const finalize = () => {
      if (settled) return
      settled = true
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
    const timer = setTimeout(finalize, 2500)
    session.recognition.addEventListener(
      'end',
      () => {
        clearTimeout(timer)
        finalize()
      },
      { once: true },
    )
    session.recognition.stop()
  })

const isWhisperInCache = () =>
  hasCacheEntry('transformers-cache', (url) => url.includes('whisper-small') && url.endsWith('.onnx'))

const abortSession = (current: ActiveSession) => {
  if (current.kind === 'browser-speech') {
    current.recognition.abort()
    return
  }
  if (current.kind === 'whisper') current.cancelled = true
  if (current.recorder.state !== 'inactive') current.recorder.stop()
  stopTracks(current.stream)
}

const finishWhisperRecording = async (
  state: BrowserSpeechState,
  session: ActiveWhisperRecording,
): Promise<VoiceTranscription> => {
  session.cancelled = true
  const blob = await stopRecorderToBlob(session.recorder, session.stream, session.chunks)
  if (blob.size === 0) return { transcript: '', engine: 'whisper-wasm' }
  const pcm = await decodeBlobToPcm16k(blob)
  return runWhisperTranscribe(ensureWhisperWorker(state), nextVoiceId(state, 'stt'), pcm, session.whisperLanguage)
}

const finishLocalAudioRecording = async (session: ActiveAudioRecording): Promise<VoiceTranscription> => {
  const blob = await stopRecorderToBlob(session.recorder, session.stream, session.chunks)
  if (blob.size === 0) return { transcript: '', engine: 'local-audio' }
  const transcript = await transcribeAudioWithPromptApi(session.api, blob, session.languageLabel)
  return { transcript, engine: 'local-audio' }
}

const finishActiveSession = (
  state: BrowserSpeechState,
  current: ActiveSession | undefined,
): Promise<VoiceTranscription> => {
  if (current === undefined) return Promise.resolve({ transcript: '', engine: 'browser-speech' })
  if (current.kind === 'whisper') return finishWhisperRecording(state, current)
  if (current.kind === 'local-audio') return finishLocalAudioRecording(current)
  return finishSpeechSession(current)
}

const beginHoldSession = async (
  state: BrowserSpeechState,
  getApi: () => PromptApi | undefined,
  { bcp47, languageLabel, whisperLanguage }: HoldVoiceOptions,
): Promise<ActiveSession> => {
  if (state.whisperCached && hasMediaRecorder() && typeof Worker !== 'undefined') {
    return startWhisperSession(state, whisperLanguage)
  }
  if (recognitionConstructor() !== undefined) {
    return startSpeechRecognitionSession(state, bcp47)
  }
  const api = getApi()
  if (api !== undefined && hasMediaRecorder() && (await supportsLocalAudioPrompt(api))) {
    return { kind: 'local-audio', api, ...(await startRecorderStream()), languageLabel }
  }
  throw new Error('Voice input is not supported in this browser.')
}

const makeInterimStream = (state: BrowserSpeechState): Stream.Stream<string> =>
  Stream.callback<string>((queue) => {
    const listener = (text: string) => {
      Queue.offerUnsafe(queue, text)
    }
    return Effect.acquireRelease(
      Effect.sync(() => {
        state.interimListeners.add(listener)
        return listener
      }),
      (registered) =>
        Effect.sync(() => {
          state.interimListeners.delete(registered)
        }),
    )
  })

const makeBrowserSpeechInput = (getApi: () => PromptApi | undefined): SpeechInputService => {
  const state: BrowserSpeechState = {
    active: undefined,
    whisperWorker: undefined,
    whisperCached: false,
    sequence: 0,
    interimListeners: new Set(),
  }
  const clearActive = () => {
    if (state.active === undefined) return
    const current = state.active
    state.active = undefined
    abortSession(current)
  }
  const checkWhisper = async (): Promise<boolean> => {
    state.whisperCached = await isWhisperInCache()
    return state.whisperCached
  }

  return {
    isSupported: () =>
      Effect.promise(async () => {
        if (recognitionConstructor() !== undefined) return true
        if (!hasMediaRecorder()) return false
        if (state.whisperCached || (await checkWhisper())) return true
        return supportsLocalAudioPrompt(getApi())
      }),
    checkWhisperCached: () => Effect.promise(checkWhisper),
    interimStream: () => makeInterimStream(state),
    downloadWhisper: () =>
      Effect.tryPromise({
        try: async () => {
          if (typeof Worker === 'undefined') throw new Error('Web Workers are unavailable in this browser.')
          const id = nextVoiceId(state, 'dl-whisper')
          await sendWorkerAck(ensureWhisperWorker(state), id, { _tag: 'Download', id })
          state.whisperCached = true
        },
        catch: (error) =>
          new SpeechInputFailure({ reason: error instanceof Error ? error.message : 'Whisper download failed.' }),
      }),
    removeWhisper: () =>
      Effect.tryPromise({
        try: async () => {
          if (typeof Worker === 'undefined') return
          const id = nextVoiceId(state, 'rm-whisper')
          await sendWorkerAck(ensureWhisperWorker(state), id, { _tag: 'Remove', id })
          state.whisperCached = false
        },
        catch: (error) =>
          new SpeechInputFailure({ reason: error instanceof Error ? error.message : 'Could not remove Whisper.' }),
      }),
    cancel: () => Effect.sync(clearActive),
    startHold: (options) =>
      Effect.tryPromise({
        try: async () => {
          clearActive()
          state.active = await beginHoldSession(state, getApi, options)
        },
        catch: (error) =>
          new SpeechInputFailure({ reason: error instanceof Error ? error.message : 'Could not start microphone.' }),
      }),
    releaseAndTranscribe: () =>
      Effect.tryPromise({
        try: () => {
          const current = state.active
          state.active = undefined
          return finishActiveSession(state, current)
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
    engine: VoiceEngineKind = 'whisper-webgpu',
    initialWhisperCached = true,
    interim: ReadonlyArray<string> = [],
  ) => {
    let cached = initialWhisperCached
    return Layer.succeed(
      SpeechInput,
      SpeechInput.of({
        isSupported: () => Effect.succeed(supported),
        checkWhisperCached: () => Effect.sync(() => cached),
        interimStream: () => Stream.fromIterable(interim),
        downloadWhisper: () =>
          Effect.sync(() => {
            cached = true
          }),
        removeWhisper: () =>
          Effect.sync(() => {
            cached = false
          }),
        startHold: () => Effect.void,
        releaseAndTranscribe: () => Effect.succeed({ transcript, engine }),
        cancel: () => Effect.void,
      }),
    )
  }
}
