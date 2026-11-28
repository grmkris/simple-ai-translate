import { Match, Schema } from 'effect'
import {
  bindWorkerHandler,
  deleteCacheEntries,
  handleWorkerCacheMeta,
  hasCacheEntry,
  hasWebGpu,
  postWorkerMessage,
} from '../workers/webgpu.ts'

const MODEL_ID = 'onnx-community/Qwen3-0.6B-ONNX'
const CACHE_NAME = 'transformers-cache'

const ChatMessageItem = Schema.Struct({
  role: Schema.Literals(['system', 'user', 'assistant']),
  content: Schema.String,
})

const WorkerRequest = Schema.Union([
  Schema.TaggedStruct('CheckCached', { id: Schema.String }),
  Schema.TaggedStruct('Download', { id: Schema.String }),
  Schema.TaggedStruct('Remove', { id: Schema.String }),
  Schema.TaggedStruct('Generate', {
    id: Schema.String,
    messages: Schema.Array(ChatMessageItem),
  }),
])
const decodeWorkerRequest = Schema.decodeUnknownOption(WorkerRequest)

type LocalLlmBackend = 'webgpu' | 'wasm'

interface LoadedLlm {
  readonly backend: LocalLlmBackend
  readonly generate: (
    messages: ReadonlyArray<{ readonly role: string; readonly content: string }>,
    onToken: (text: string) => void,
  ) => Promise<void>
}

let loadedPromise: Promise<LoadedLlm> | undefined

const isCachedInStorage = () => hasCacheEntry(CACHE_NAME, (url) => url.includes('Qwen3-0.6B') && url.endsWith('.onnx'))

const clearFromStorage = async (): Promise<void> => {
  loadedPromise = undefined
  await deleteCacheEntries(CACHE_NAME, (url) => url.includes('Qwen3-0.6B'))
}

const stripThinkingTags = (chunk: string, state: { inThink: boolean }): string => {
  let remaining = chunk
  let output = ''
  while (remaining.length > 0) {
    if (state.inThink) {
      const closeIdx = remaining.indexOf('</think>')
      if (closeIdx === -1) return output
      remaining = remaining.slice(closeIdx + '</think>'.length)
      state.inThink = false
    } else {
      const openIdx = remaining.indexOf('<think>')
      if (openIdx === -1) {
        output += remaining
        return output
      }
      output += remaining.slice(0, openIdx)
      remaining = remaining.slice(openIdx + '<think>'.length)
      state.inThink = true
    }
  }
  return output
}

const makeProgressReporter = (id: string) => {
  const progressMap = new Map<string, { loaded: number; total: number }>()
  return (info: { status?: string; file?: string; loaded?: number; total?: number; progress?: number }) => {
    if (
      info.file !== undefined &&
      typeof info.loaded === 'number' &&
      typeof info.total === 'number' &&
      info.total > 0
    ) {
      progressMap.set(info.file, { loaded: info.loaded, total: info.total })
      let sumLoaded = 0
      let sumTotal = 0
      for (const entry of progressMap.values()) {
        sumLoaded += entry.loaded
        sumTotal += entry.total
      }
      if (sumTotal > 0) {
        postWorkerMessage({ _tag: 'Progress', id, percent: Math.min(99, Math.round((sumLoaded / sumTotal) * 100)) })
      }
      return
    }
    if (info.status === 'progress' && typeof info.progress === 'number') {
      postWorkerMessage({ _tag: 'Progress', id, percent: Math.min(99, Math.round(info.progress)) })
    }
  }
}

const loadLlm = async (id: string): Promise<LoadedLlm> => {
  const { TextStreamer, pipeline } = await import('@huggingface/transformers')
  const preferWebGpu = await hasWebGpu()
  const backend: LocalLlmBackend = preferWebGpu ? 'webgpu' : 'wasm'
  const onProgress = makeProgressReporter(id)

  const loadOn = async (device: LocalLlmBackend): Promise<LoadedLlm> => {
    const dtype = device === 'webgpu' ? 'q4f16' : 'q4'
    const generator = await pipeline('text-generation', MODEL_ID, {
      device,
      dtype,
      progress_callback: onProgress,
    })
    return {
      backend: device,
      generate: async (messages, onToken) => {
        const thinkState = { inThink: false }
        const streamer = new TextStreamer(generator.tokenizer, {
          skip_prompt: true,
          skip_special_tokens: true,
          callback_function: (token: string) => {
            const cleaned = stripThinkingTags(token, thinkState)
            if (cleaned.length > 0) onToken(cleaned)
          },
        })
        const chat = messages.map((msg) => ({
          role: msg.role,
          content: msg.role === 'system' ? `${msg.content}\n/no_think` : msg.content,
        }))
        await generator(chat, {
          max_new_tokens: 320,
          do_sample: false,
          return_full_text: false,
          streamer,
        })
      },
    }
  }

  try {
    return await loadOn(backend)
  } catch {
    if (backend === 'wasm') throw new Error('Could not initialize offline Qwen3 WASM engine.')
    return await loadOn('wasm')
  }
}

const ensureLoaded = (id: string): Promise<LoadedLlm> => {
  loadedPromise ??= loadLlm(id).catch((error: unknown) => {
    loadedPromise = undefined
    throw error
  })
  return loadedPromise
}

const cacheHooks = {
  isCached: async () => loadedPromise !== undefined || (await isCachedInStorage()),
  ensureLoaded,
  clear: clearFromStorage,
  downloadError: 'Offline model download failed.',
}

const handleRequest = Match.type<typeof WorkerRequest.Type>().pipe(
  Match.tag('CheckCached', (req) => handleWorkerCacheMeta(req, cacheHooks)),
  Match.tag('Download', (req) => handleWorkerCacheMeta(req, cacheHooks)),
  Match.tag('Remove', (req) => handleWorkerCacheMeta(req, cacheHooks)),
  Match.tag('Generate', async ({ id, messages }) => {
    try {
      const { backend, generate } = await ensureLoaded(id)
      await generate(messages, (text) => {
        postWorkerMessage({ _tag: 'Delta', id, text })
      })
      postWorkerMessage({ _tag: 'Done', id, backend })
    } catch (error) {
      postWorkerMessage({
        _tag: 'Error',
        id,
        message: error instanceof Error ? error.message : 'Offline translation failed.',
      })
    }
  }),
  Match.exhaustive,
)

bindWorkerHandler(decodeWorkerRequest, handleRequest)
