import { LANGUAGES, SUPPORTED_LANGUAGES, type LanguageCode } from '@simple-ai-translate/protocol'
import { Context, Effect, Layer, Option, Schema } from 'effect'
import { hasCacheEntry, listStoredPiperIds, requestWorker, sendWorkerAck } from '../workers/webgpu.ts'

export const TtsEngineKind = Schema.Literals(['kokoro-webgpu', 'kokoro-wasm', 'piper-wasm', 'browser-speech'])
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
  readonly listCachedVoices: () => Effect.Effect<ReadonlyArray<LanguageCode>>
  readonly downloadVoice: (language: LanguageCode) => Effect.Effect<void, TtsFailure>
  readonly removeVoice: (language: LanguageCode) => Effect.Effect<void, TtsFailure>
  readonly speak: (request: SpeakRequest) => Effect.Effect<SpeakOutcome, TtsFailure>
  readonly stop: () => Effect.Effect<void>
}

interface KokoroAudioPayload {
  readonly id: string
  readonly backend: 'webgpu' | 'wasm'
  readonly sampleRate: number
  readonly samples: Float32Array
}

interface PiperAudioPayload {
  readonly id: string
  readonly wavBuffer: ArrayBuffer
}

const KokoroAudioMeta = Schema.TaggedStruct('Audio', {
  id: Schema.String,
  backend: Schema.Literals(['webgpu', 'wasm']),
  sampleRate: Schema.Number,
})
const decodeKokoroAudioMeta = Schema.decodeUnknownOption(KokoroAudioMeta)

const PiperAudioMeta = Schema.TaggedStruct('Audio', {
  id: Schema.String,
  voiceId: Schema.String,
})
const decodePiperAudioMeta = Schema.decodeUnknownOption(PiperAudioMeta)

const extractKokoroAudio = (value: unknown): KokoroAudioPayload | undefined => {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('samples' in value) ||
    !(value.samples instanceof Float32Array)
  ) {
    return undefined
  }
  const meta = decodeKokoroAudioMeta(value)
  if (Option.isNone(meta)) return undefined
  return {
    id: meta.value.id,
    backend: meta.value.backend,
    sampleRate: meta.value.sampleRate,
    samples: value.samples,
  }
}

const extractPiperAudio = (value: unknown): PiperAudioPayload | undefined => {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('wavBuffer' in value) ||
    !(value.wavBuffer instanceof ArrayBuffer)
  ) {
    return undefined
  }
  const meta = decodePiperAudioMeta(value)
  if (Option.isNone(meta)) return undefined
  return { id: meta.value.id, wavBuffer: value.wavBuffer }
}

const playAudioBuffer = (
  context: AudioContext,
  buffer: AudioBuffer,
  onSource: (source: AudioBufferSourceNode) => void,
) =>
  new Promise<void>((resolve, reject) => {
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

const playSamples = (samples: Float32Array, sampleRate: number, onSource: (source: AudioBufferSourceNode) => void) => {
  const context = new AudioContext({ sampleRate })
  const buffer = context.createBuffer(1, samples.length, sampleRate)
  buffer.copyToChannel(new Float32Array(samples), 0)
  return playAudioBuffer(context, buffer, onSource)
}

const playWavBuffer = async (wavBuffer: ArrayBuffer, onSource: (source: AudioBufferSourceNode) => void) => {
  const context = new AudioContext()
  try {
    const buffer = await context.decodeAudioData(wavBuffer)
    await playAudioBuffer(context, buffer, onSource)
  } catch (error) {
    await context.close().catch(() => undefined)
    throw error
  }
}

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

const runKokoroRequest = async (
  worker: Worker,
  id: string,
  text: string,
  voice: 'af_heart' | 'bf_emma',
  onSource: (source: AudioBufferSourceNode) => void,
): Promise<SpeakOutcome> => {
  const audio = await requestWorker(worker, id, { _tag: 'Synthesize', id, text, voice }, (data) => {
    const payload = extractKokoroAudio(data)
    return payload !== undefined && payload.id === id ? payload : undefined
  })
  const engine: TtsEngineKind = audio.backend === 'webgpu' ? 'kokoro-webgpu' : 'kokoro-wasm'
  await playSamples(audio.samples, audio.sampleRate, onSource)
  return { engine }
}

const runPiperRequest = async (
  worker: Worker,
  id: string,
  text: string,
  voiceId: string,
  onSource: (source: AudioBufferSourceNode) => void,
): Promise<SpeakOutcome> => {
  const audio = await requestWorker(worker, id, { _tag: 'Synthesize', id, voiceId, text }, (data) => {
    const payload = extractPiperAudio(data)
    return payload !== undefined && payload.id === id ? payload : undefined
  })
  await playWavBuffer(audio.wavBuffer, onSource)
  return { engine: 'piper-wasm' }
}

const discoverCachedVoices = async (cachedSet: Set<LanguageCode>): Promise<ReadonlyArray<LanguageCode>> => {
  const [kokoroCached, piperIds] = await Promise.all([
    hasCacheEntry('transformers-cache', (url) => url.includes('Kokoro-82M') && url.endsWith('.onnx')),
    listStoredPiperIds(),
  ])
  cachedSet.clear()
  if (kokoroCached) cachedSet.add('en')
  const piperIdSet = new Set(piperIds)
  for (const code of SUPPORTED_LANGUAGES) {
    const piper = LANGUAGES[code].piperVoice
    if (piper !== undefined && piperIdSet.has(piper.id)) {
      cachedSet.add(code)
    }
  }
  return [...cachedSet]
}

interface BrowserTtsState {
  kokoroWorker: Worker | undefined
  piperWorker: Worker | undefined
  activeSource: AudioBufferSourceNode | undefined
  sequence: number
  readonly cachedSet: Set<LanguageCode>
}

const nextTtsId = (state: BrowserTtsState, prefix: string): string => {
  state.sequence += 1
  return `${prefix}-${String(state.sequence)}`
}

const ensureKokoroWorker = (state: BrowserTtsState): Worker => {
  state.kokoroWorker ??= new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' })
  return state.kokoroWorker
}

const ensurePiperWorker = (state: BrowserTtsState): Worker => {
  state.piperWorker ??= new Worker(new URL('./piper.worker.ts', import.meta.url), { type: 'module' })
  return state.piperWorker
}

const stopTtsPlayback = (state: BrowserTtsState) => {
  if (state.activeSource !== undefined) {
    try {
      state.activeSource.stop()
    } catch {
      state.activeSource = undefined
    }
    state.activeSource = undefined
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
}

const performBrowserSpeak = async (state: BrowserTtsState, { text, language }: SpeakRequest): Promise<SpeakOutcome> => {
  const clean = text.trim()
  if (clean.length === 0) return { engine: 'browser-speech' }
  stopTtsPlayback(state)
  const info = LANGUAGES[language]
  const setSource = (source: AudioBufferSourceNode) => {
    state.activeSource = source
  }
  if (info.kokoroVoice !== undefined && typeof Worker !== 'undefined') {
    try {
      const outcome = await runKokoroRequest(
        ensureKokoroWorker(state),
        nextTtsId(state, 'kokoro'),
        clean,
        info.kokoroVoice,
        setSource,
      )
      state.cachedSet.add('en')
      return outcome
    } catch {
      await speakWithBrowser(clean, info.bcp47)
      return { engine: 'browser-speech' }
    }
  }
  if (info.piperVoice !== undefined && state.cachedSet.has(language) && typeof Worker !== 'undefined') {
    try {
      return await runPiperRequest(
        ensurePiperWorker(state),
        nextTtsId(state, 'piper'),
        clean,
        info.piperVoice.id,
        setSource,
      )
    } catch {
      await speakWithBrowser(clean, info.bcp47)
      return { engine: 'browser-speech' }
    }
  }
  await speakWithBrowser(clean, info.bcp47)
  return { engine: 'browser-speech' }
}

const downloadLocalVoice = async (state: BrowserTtsState, language: LanguageCode): Promise<void> => {
  if (typeof Worker === 'undefined') throw new Error('Web Workers are unavailable in this browser.')
  const info = LANGUAGES[language]
  if (info.kokoroVoice !== undefined) {
    const id = nextTtsId(state, 'dl-kokoro')
    await sendWorkerAck(ensureKokoroWorker(state), id, { _tag: 'Download', id })
    state.cachedSet.add(language)
    return
  }
  if (info.piperVoice !== undefined) {
    const id = nextTtsId(state, 'dl-piper')
    await sendWorkerAck(ensurePiperWorker(state), id, { _tag: 'Download', id, voiceId: info.piperVoice.id })
    state.cachedSet.add(language)
    return
  }
  throw new Error(`${info.label} uses the device OS voice.`)
}

const removeLocalVoice = async (state: BrowserTtsState, language: LanguageCode): Promise<void> => {
  if (typeof Worker === 'undefined') return
  const info = LANGUAGES[language]
  if (info.kokoroVoice !== undefined) {
    const id = nextTtsId(state, 'rm-kokoro')
    await sendWorkerAck(ensureKokoroWorker(state), id, { _tag: 'Remove', id })
    state.cachedSet.delete(language)
    return
  }
  if (info.piperVoice !== undefined) {
    const id = nextTtsId(state, 'rm-piper')
    await sendWorkerAck(ensurePiperWorker(state), id, { _tag: 'Remove', id, voiceId: info.piperVoice.id })
    state.cachedSet.delete(language)
  }
}

const makeBrowserSynthesizer = (): SpeechSynthesizerService => {
  const state: BrowserTtsState = {
    kokoroWorker: undefined,
    piperWorker: undefined,
    activeSource: undefined,
    sequence: 0,
    cachedSet: new Set<LanguageCode>(),
  }
  return {
    warmupKokoro: () =>
      Effect.sync(() => {
        if (typeof Worker !== 'undefined') ensureKokoroWorker(state).postMessage({ _tag: 'Warmup' }, [])
      }),
    listCachedVoices: () => Effect.promise(() => discoverCachedVoices(state.cachedSet)),
    downloadVoice: (language) =>
      Effect.tryPromise({
        try: () => downloadLocalVoice(state, language),
        catch: (error) =>
          new TtsFailure({ reason: error instanceof Error ? error.message : 'Could not download voice pack.' }),
      }),
    removeVoice: (language) =>
      Effect.tryPromise({
        try: () => removeLocalVoice(state, language),
        catch: (error) =>
          new TtsFailure({ reason: error instanceof Error ? error.message : 'Could not remove voice pack.' }),
      }),
    stop: () => Effect.sync(() => stopTtsPlayback(state)),
    speak: (request) =>
      Effect.tryPromise({
        try: () => performBrowserSpeak(state, request),
        catch: (error) =>
          new TtsFailure({ reason: error instanceof Error ? error.message : 'Could not speak translation.' }),
      }),
  }
}

export class SpeechSynthesizer extends Context.Service<SpeechSynthesizer, SpeechSynthesizerService>()(
  '@simple-ai-translate/web/SpeechSynthesizer',
) {
  static readonly layerBrowser = Layer.sync(SpeechSynthesizer, makeBrowserSynthesizer)

  static readonly layerTest = (
    spoken: Array<SpeakRequest> = [],
    initialCached: ReadonlyArray<LanguageCode> = ['en'],
  ) => {
    const cached = new Set<LanguageCode>(initialCached)
    return Layer.succeed(
      SpeechSynthesizer,
      SpeechSynthesizer.of({
        warmupKokoro: () => Effect.void,
        listCachedVoices: () => Effect.sync(() => [...cached]),
        downloadVoice: (language) =>
          Effect.sync(() => {
            cached.add(language)
          }),
        removeVoice: (language) =>
          Effect.sync(() => {
            cached.delete(language)
          }),
        stop: () => Effect.void,
        speak: (request) =>
          Effect.sync(() => {
            spoken.push(request)
            const info = LANGUAGES[request.language]
            const engine: TtsEngineKind =
              info.kokoroVoice !== undefined
                ? 'kokoro-webgpu'
                : info.piperVoice !== undefined && cached.has(request.language)
                  ? 'piper-wasm'
                  : 'browser-speech'
            return { engine }
          }),
      }),
    )
  }
}
