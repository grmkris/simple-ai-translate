import { Context, Effect, Layer, Option, Queue, Schema, Stream } from 'effect'
import {
  browserPromptApi,
  supportsLocalAudioPrompt,
  transcribeAudioWithPromptApi,
  type PromptApi,
} from '../chat/PromptApi.ts'
import { hasCacheEntry, hasWebGpu, requestWorker, sendWorkerAck } from '../workers/webgpu.ts'
import { startPcmCapture, type PcmCaptureSession } from './pcmCapture.ts'
import {
  abortSpeechSession,
  finishSpeechSession,
  recognitionConstructor,
  startSpeechRecognitionSession,
  type ActiveSpeechRecognition,
} from './webSpeech.ts'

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
  readonly downloadProgressStream: () => Stream.Stream<number>
  readonly interimStream: () => Stream.Stream<string>
  readonly startHold: (options: HoldVoiceOptions) => Effect.Effect<void, SpeechInputFailure>
  readonly releaseAndTranscribe: () => Effect.Effect<VoiceTranscription, SpeechInputFailure>
  readonly cancel: () => Effect.Effect<void>
}

const WhisperTranscriptEvent = Schema.TaggedStruct('Transcript', {
  id: Schema.String,
  text: Schema.String,
  backend: Schema.Literals(['webgpu', 'wasm']),
})
const decodeWhisperTranscript = Schema.decodeUnknownOption(WhisperTranscriptEvent)

const hasAudioInput = (): boolean =>
  typeof AudioContext !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  'mediaDevices' in navigator &&
  typeof navigator.mediaDevices.getUserMedia === 'function'

const hasMediaRecorder = (): boolean =>
  typeof MediaRecorder !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  'mediaDevices' in navigator &&
  typeof navigator.mediaDevices.getUserMedia === 'function'

interface ActiveWhisperRecording {
  readonly kind: 'whisper'
  readonly capture: PcmCaptureSession
  readonly whisperLanguage: string
  readonly previewTimer: ReturnType<typeof setInterval> | undefined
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

type ActiveSession = ActiveWhisperRecording | ActiveAudioRecording | ActiveSpeechRecognition

interface BrowserSpeechState {
  active: ActiveSession | undefined
  whisperWorker: Worker | undefined
  whisperCached: boolean
  sequence: number
  readonly interimListeners: Set<(text: string) => void>
  readonly progressListeners: Set<(percent: number) => void>
}

const stopTracks = (stream: MediaStream) => {
  for (const track of stream.getTracks()) track.stop()
}

const emitInterim = (state: BrowserSpeechState, text: string) => {
  const clean = text.trim()
  if (clean.length === 0) return
  for (const listener of state.interimListeners) listener(clean)
}

const emitProgress = (state: BrowserSpeechState, percent: number) => {
  for (const listener of state.progressListeners) listener(percent)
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

const runWhisperPreview = async (state: BrowserSpeechState, session: ActiveWhisperRecording): Promise<void> => {
  if (session.previewBusy || session.cancelled) return
  const pcm = session.capture.snapshot16k()
  if (pcm.length < 4_800) return
  session.previewBusy = true
  try {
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

const startWhisperSession = async (
  state: BrowserSpeechState,
  whisperLanguage: string,
): Promise<ActiveWhisperRecording> => {
  const capture = await startPcmCapture()
  const webGpu = await hasWebGpu()
  const session: ActiveWhisperRecording = {
    kind: 'whisper',
    capture,
    whisperLanguage,
    previewTimer: undefined,
    previewBusy: false,
    cancelled: false,
  }
  const timer = webGpu
    ? setInterval(() => {
        runWhisperPreview(state, session).catch(() => undefined)
      }, 1500)
    : undefined
  return { ...session, previewTimer: timer }
}

const startRecorderStream = async () => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const recorder = new MediaRecorder(stream)
  const chunks: Array<Blob> = []
  recorder.addEventListener('dataavailable', (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  })
  recorder.start()
  return { stream, recorder, chunks }
}

const stopRecorderToBlob = (recorder: MediaRecorder, stream: MediaStream, chunks: ReadonlyArray<Blob>): Promise<Blob> =>
  new Promise((resolve) => {
    const finalize = () => {
      stopTracks(stream)
      resolve(new Blob([...chunks], { type: recorder.mimeType || 'audio/mp4' }))
    }
    if (recorder.state === 'inactive') {
      finalize()
      return
    }
    recorder.addEventListener('stop', finalize, { once: true })
    recorder.stop()
  })

const isWhisperInCache = () =>
  hasCacheEntry(
    'transformers-cache',
    (url) => (url.includes('whisper-base') || url.includes('whisper-small')) && url.endsWith('.onnx'),
  )

const abortSession = (current: ActiveSession) => {
  if (current.kind === 'browser-speech') {
    abortSpeechSession(current)
    return
  }
  if (current.kind === 'whisper') {
    current.cancelled = true
    if (current.previewTimer !== undefined) clearInterval(current.previewTimer)
    current.capture.abort().catch(() => undefined)
    return
  }
  if (current.recorder.state !== 'inactive') current.recorder.stop()
  stopTracks(current.stream)
}

const finishWhisperRecording = async (
  state: BrowserSpeechState,
  session: ActiveWhisperRecording,
): Promise<VoiceTranscription> => {
  session.cancelled = true
  if (session.previewTimer !== undefined) clearInterval(session.previewTimer)
  const pcm = await session.capture.stopAndRead16k()
  if (pcm.length < 1_600) return { transcript: '', engine: 'whisper-wasm' }
  return runWhisperTranscribe(ensureWhisperWorker(state), nextVoiceId(state, 'stt'), pcm, session.whisperLanguage)
}

const finishLocalAudioRecording = async (session: ActiveAudioRecording): Promise<VoiceTranscription> => {
  const blob = await stopRecorderToBlob(session.recorder, session.stream, session.chunks)
  if (blob.size === 0) return { transcript: '', engine: 'local-audio' }
  const transcript = await transcribeAudioWithPromptApi(session.api, blob, session.languageLabel)
  return { transcript, engine: 'local-audio' }
}

const finishActiveSession = async (
  state: BrowserSpeechState,
  current: ActiveSession | undefined,
): Promise<VoiceTranscription> => {
  if (current === undefined) return { transcript: '', engine: 'browser-speech' }
  if (current.kind === 'whisper') return finishWhisperRecording(state, current)
  if (current.kind === 'local-audio') return finishLocalAudioRecording(current)
  return { transcript: await finishSpeechSession(current), engine: 'browser-speech' }
}

const beginHoldSession = async (
  state: BrowserSpeechState,
  getApi: () => PromptApi | undefined,
  { bcp47, languageLabel, whisperLanguage }: HoldVoiceOptions,
): Promise<ActiveSession> => {
  if (state.whisperCached && hasAudioInput() && typeof Worker !== 'undefined') {
    return startWhisperSession(state, whisperLanguage)
  }
  if (recognitionConstructor() !== undefined) {
    return startSpeechRecognitionSession(bcp47, (text) => emitInterim(state, text))
  }
  const api = getApi()
  if (api !== undefined && hasMediaRecorder() && (await supportsLocalAudioPrompt(api))) {
    return { kind: 'local-audio', api, ...(await startRecorderStream()), languageLabel }
  }
  throw new Error('Download Whisper Base in Offline models for voice input on this device.')
}

const makeListenerStream = <T>(listeners: Set<(value: T) => void>): Stream.Stream<T> =>
  Stream.callback<T>((queue) => {
    const listener = (value: T) => {
      Queue.offerUnsafe(queue, value)
    }
    return Effect.acquireRelease(
      Effect.sync(() => {
        listeners.add(listener)
        return listener
      }),
      (registered) =>
        Effect.sync(() => {
          listeners.delete(registered)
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
    progressListeners: new Set(),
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
        if (hasAudioInput() && (state.whisperCached || (await checkWhisper()))) return true
        if (hasMediaRecorder()) return supportsLocalAudioPrompt(getApi())
        return false
      }),
    checkWhisperCached: () => Effect.promise(checkWhisper),
    downloadProgressStream: () => makeListenerStream(state.progressListeners),
    interimStream: () => makeListenerStream(state.interimListeners),
    downloadWhisper: () =>
      Effect.tryPromise({
        try: async () => {
          if (typeof Worker === 'undefined') throw new Error('Web Workers are unavailable in this browser.')
          const id = nextVoiceId(state, 'dl-whisper')
          await sendWorkerAck(ensureWhisperWorker(state), id, { _tag: 'Download', id }, (percent) =>
            emitProgress(state, percent),
          )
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
        downloadProgressStream: () => Stream.empty,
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
