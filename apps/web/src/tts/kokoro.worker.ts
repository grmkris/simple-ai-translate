import { Match, Schema } from 'effect'
import { bindWorkerHandler, deleteCacheEntries, hasWebGpu } from '../workers/webgpu.ts'

const WorkerRequest = Schema.Union([
  Schema.TaggedStruct('Warmup', {}),
  Schema.TaggedStruct('Download', { id: Schema.String }),
  Schema.TaggedStruct('Remove', { id: Schema.String }),
  Schema.TaggedStruct('Synthesize', {
    id: Schema.String,
    text: Schema.String,
    voice: Schema.Literals(['af_heart', 'bf_emma']),
  }),
])
const decodeWorkerRequest = Schema.decodeUnknownOption(WorkerRequest)

type KokoroBackend = 'webgpu' | 'wasm'

interface LoadedKokoro {
  readonly backend: KokoroBackend
  readonly tts: {
    readonly generate: (
      text: string,
      options?: { readonly voice?: 'af_heart' | 'bf_emma'; readonly speed?: number },
    ) => Promise<{ readonly audio: Float32Array; readonly sampling_rate: number }>
  }
}

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX'
let loadedPromise: Promise<LoadedKokoro> | undefined

const post = (message: unknown, transfer: Transferable[] = []) => {
  globalThis.postMessage(message, { transfer })
}

const loadKokoro = async (): Promise<LoadedKokoro> => {
  const { KokoroTTS } = await import('kokoro-js')
  const preferWebGpu = await hasWebGpu()
  const backend: KokoroBackend = preferWebGpu ? 'webgpu' : 'wasm'
  const dtype = preferWebGpu ? 'fp32' : 'q8'
  post({ _tag: 'Status', phase: 'loading', backend })
  try {
    const tts = await KokoroTTS.from_pretrained(MODEL_ID, {
      dtype,
      device: backend,
      progress_callback: (info) => {
        if (info.status === 'progress' && typeof info.progress === 'number') {
          post({ _tag: 'Progress', backend, percent: Math.round(info.progress) })
        }
      },
    })
    post({ _tag: 'Status', phase: 'ready', backend })
    return { backend, tts }
  } catch {
    if (backend === 'wasm') throw new Error('Could not initialize Kokoro WASM engine.')
    post({ _tag: 'Status', phase: 'loading', backend: 'wasm' })
    const tts = await KokoroTTS.from_pretrained(MODEL_ID, { dtype: 'q8', device: 'wasm' })
    post({ _tag: 'Status', phase: 'ready', backend: 'wasm' })
    return { backend: 'wasm', tts }
  }
}

const ensureLoaded = (): Promise<LoadedKokoro> => {
  loadedPromise ??= loadKokoro().catch((error: unknown) => {
    loadedPromise = undefined
    throw error
  })
  return loadedPromise
}

const handleWarmup = async (): Promise<void> => {
  try {
    await ensureLoaded()
  } catch (error) {
    post({ _tag: 'Error', id: 'warmup', message: error instanceof Error ? error.message : 'Kokoro load failed.' })
  }
}

const handleDownload = async (id: string): Promise<void> => {
  try {
    const { backend } = await ensureLoaded()
    post({ _tag: 'Downloaded', id, backend })
  } catch (error) {
    post({ _tag: 'Error', id, message: error instanceof Error ? error.message : 'Kokoro download failed.' })
  }
}

const handleRemove = async (id: string): Promise<void> => {
  loadedPromise = undefined
  await deleteCacheEntries('transformers-cache', (url) => url.includes('Kokoro-82M'))
  await deleteCacheEntries('kokoro-voices', () => true)
  post({ _tag: 'Removed', id })
}

const handleSynthesize = async (req: {
  readonly id: string
  readonly text: string
  readonly voice: 'af_heart' | 'bf_emma'
}): Promise<void> => {
  try {
    const { backend, tts } = await ensureLoaded()
    const raw = await tts.generate(req.text, { voice: req.voice, speed: 1 })
    const samples = new Float32Array(raw.audio)
    post(
      {
        _tag: 'Audio',
        id: req.id,
        backend,
        sampleRate: raw.sampling_rate,
        samples,
      },
      [samples.buffer],
    )
  } catch (error) {
    post({
      _tag: 'Error',
      id: req.id,
      message: error instanceof Error ? error.message : 'Kokoro synthesis failed.',
    })
  }
}

const dispatchRequest = Match.type<typeof WorkerRequest.Type>().pipe(
  Match.tag('Warmup', () => handleWarmup()),
  Match.tag('Download', ({ id }) => handleDownload(id)),
  Match.tag('Remove', ({ id }) => handleRemove(id)),
  Match.tag('Synthesize', (req) => handleSynthesize(req)),
  Match.exhaustive,
)

bindWorkerHandler(decodeWorkerRequest, dispatchRequest)
