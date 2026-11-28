import { Option, Schema } from 'effect'
import { clearPartialDownloads, installResumableFetch } from '../workers/resumableFetch.ts'
import {
  clearModelReady,
  deleteCacheEntries,
  handleWorkerCacheMeta,
  hasWebGpu,
  isModelMarkedReady,
  makeWorkerProgressReporter,
  markModelReady,
  modelReadyKey,
  postWorkerMessage,
} from '../workers/webgpu.ts'

const MODEL_ID = 'onnx-community/whisper-base'
const CACHE_NAME = 'transformers-cache'

const MetaRequest = Schema.Union([
  Schema.TaggedStruct('CheckCached', { id: Schema.String }),
  Schema.TaggedStruct('Download', { id: Schema.String }),
  Schema.TaggedStruct('Remove', { id: Schema.String }),
])
const decodeMetaRequest = Schema.decodeUnknownOption(MetaRequest)

const TranscribeMeta = Schema.TaggedStruct('Transcribe', {
  id: Schema.String,
  language: Schema.String,
})
const decodeTranscribeMeta = Schema.decodeUnknownOption(TranscribeMeta)

const SingleTranscript = Schema.Struct({ text: Schema.String })
const ListTranscript = Schema.Array(SingleTranscript)
const decodeSingleTranscript = Schema.decodeUnknownOption(SingleTranscript)
const decodeListTranscript = Schema.decodeUnknownOption(ListTranscript)

type WhisperBackend = 'webgpu' | 'wasm'

interface LoadedWhisper {
  readonly backend: WhisperBackend
  readonly run: (audio: Float32Array, language: string) => Promise<string>
}

let loadedPromise: Promise<LoadedWhisper> | undefined

const WHISPER_READY_KEY = modelReadyKey('whisper')

const isCachedInStorage = () => isModelMarkedReady(CACHE_NAME, WHISPER_READY_KEY)

const clearFromStorage = async (): Promise<void> => {
  loadedPromise = undefined
  await Promise.all([
    deleteCacheEntries(CACHE_NAME, (url) => url.includes('whisper-base') || url.includes('whisper-small')),
    clearModelReady(CACHE_NAME, WHISPER_READY_KEY),
    clearPartialDownloads('whisper-base'),
  ])
}

const extractText = (value: unknown): string => {
  const single = decodeSingleTranscript(value)
  if (Option.isSome(single)) return single.value.text.trim()
  const list = decodeListTranscript(value)
  if (Option.isSome(list)) {
    return list.value
      .map((entry) => entry.text)
      .join(' ')
      .trim()
  }
  return ''
}

const loadWhisper = async (id: string): Promise<LoadedWhisper> => {
  const { env, pipeline } = await import('@huggingface/transformers')
  installResumableFetch(env)
  const preferWebGpu = await hasWebGpu()
  const backend: WhisperBackend = preferWebGpu ? 'webgpu' : 'wasm'
  const loadWith = async (device: WhisperBackend): Promise<LoadedWhisper> => {
    const dtype = device === 'webgpu' ? ({ encoder_model: 'fp32', decoder_model_merged: 'q4' } as const) : 'q8'
    const transcriber = await pipeline('automatic-speech-recognition', MODEL_ID, {
      device,
      dtype,
      progress_callback: makeWorkerProgressReporter(id, 78_000_000),
    })
    await markModelReady(CACHE_NAME, WHISPER_READY_KEY)
    return {
      backend: device,
      run: async (audio, language) => {
        const output: unknown = await transcriber(audio, { language, task: 'transcribe' })
        return extractText(output)
      },
    }
  }
  try {
    return await loadWith(backend)
  } catch {
    if (backend === 'wasm') throw new Error('Could not initialize Whisper WASM engine.')
    return await loadWith('wasm')
  }
}

const ensureLoaded = (id: string): Promise<LoadedWhisper> => {
  loadedPromise ??= loadWhisper(id).catch((error: unknown) => {
    loadedPromise = undefined
    throw error
  })
  return loadedPromise
}

const handleMeta = (req: typeof MetaRequest.Type) =>
  handleWorkerCacheMeta(req, {
    isCached: async () => loadedPromise !== undefined || (await isCachedInStorage()),
    ensureLoaded,
    clear: clearFromStorage,
    downloadError: 'Whisper download failed.',
  })

const extractTranscribePayload = (
  value: unknown,
): { readonly id: string; readonly language: string; readonly audio: Float32Array } | undefined => {
  if (typeof value !== 'object' || value === null || !('audio' in value) || !(value.audio instanceof Float32Array)) {
    return undefined
  }
  const meta = decodeTranscribeMeta(value)
  if (Option.isNone(meta)) return undefined
  return { id: meta.value.id, language: meta.value.language, audio: value.audio }
}

const handleTranscribe = async (payload: {
  readonly id: string
  readonly language: string
  readonly audio: Float32Array
}): Promise<void> => {
  try {
    const { backend, run } = await ensureLoaded(payload.id)
    const text = await run(payload.audio, payload.language)
    postWorkerMessage({ _tag: 'Transcript', id: payload.id, text, backend })
  } catch (error) {
    postWorkerMessage({
      _tag: 'Error',
      id: payload.id,
      message: error instanceof Error ? error.message : 'Whisper failed.',
    })
  }
}

globalThis.addEventListener('message', (event: MessageEvent<unknown>) => {
  const transcribe = extractTranscribePayload(event.data)
  if (transcribe !== undefined) {
    handleTranscribe(transcribe).catch(() => undefined)
    return
  }
  const parsed = decodeMetaRequest(event.data)
  if (Option.isNone(parsed)) return
  handleMeta(parsed.value).catch(() => undefined)
})
