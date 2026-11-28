import { Match, Schema } from 'effect'
import { clearPartialDownloads, installResumableFetch } from '../workers/resumableFetch.ts'
import {
  bindWorkerHandler,
  clearModelReady,
  deleteCacheEntries,
  hasWebGpu,
  isModelMarkedReady,
  makeWorkerProgressReporter,
  markModelReady,
  modelReadyKey,
  postWorkerMessage,
} from '../workers/webgpu.ts'
import {
  LOCAL_LLM_IDS,
  LOCAL_LLM_SPECS,
  LocalLlmId,
  matchesLocalLlmCacheUrl,
  stripThoughtChunk,
  type LocalLlmSpec,
  type ThoughtFilterState,
} from './LocalLlmCatalog.ts'

const CACHE_NAME = 'transformers-cache'

const ChatMessageItem = Schema.Struct({
  role: Schema.Literals(['system', 'user', 'assistant']),
  content: Schema.String,
  images: Schema.optionalKey(Schema.Array(Schema.String)),
})
type ChatMessagePayload = typeof ChatMessageItem.Type

const WorkerRequest = Schema.Union([
  Schema.TaggedStruct('ListCached', { id: Schema.String }),
  Schema.TaggedStruct('Download', { id: Schema.String, modelId: LocalLlmId }),
  Schema.TaggedStruct('Remove', { id: Schema.String, modelId: LocalLlmId }),
  Schema.TaggedStruct('Generate', {
    id: Schema.String,
    modelId: LocalLlmId,
    messages: Schema.Array(ChatMessageItem),
  }),
])
const decodeWorkerRequest = Schema.decodeUnknownOption(WorkerRequest)

type LocalLlmBackend = 'webgpu' | 'wasm'

interface LoadedLlm {
  readonly modelId: LocalLlmId
  readonly backend: LocalLlmBackend
  readonly dispose: () => Promise<void>
  readonly generate: (messages: ReadonlyArray<ChatMessagePayload>, onToken: (text: string) => void) => Promise<void>
}

let activeModelId: LocalLlmId | undefined
let loadedPromise: Promise<LoadedLlm> | undefined

const isModelCached = (modelId: LocalLlmId): Promise<boolean> =>
  isModelMarkedReady(CACHE_NAME, modelReadyKey('llm', modelId))

const listCachedModels = async (): Promise<ReadonlyArray<LocalLlmId>> => {
  const results = await Promise.all(LOCAL_LLM_IDS.map(async (id) => ({ id, cached: await isModelCached(id) })))
  return results.filter((entry) => entry.cached || entry.id === activeModelId).map((entry) => entry.id)
}

const unloadActive = async (): Promise<void> => {
  const current = loadedPromise
  loadedPromise = undefined
  activeModelId = undefined
  if (current === undefined) return
  try {
    const loaded = await current
    await loaded.dispose()
  } catch {
    return
  }
}

const clearModelFromStorage = async (modelId: LocalLlmId): Promise<void> => {
  if (activeModelId === modelId) await unloadActive()
  await Promise.all([
    deleteCacheEntries(CACHE_NAME, (url) => matchesLocalLlmCacheUrl(modelId, url)),
    clearModelReady(CACHE_NAME, modelReadyKey('llm', modelId)),
    clearPartialDownloads(LOCAL_LLM_SPECS[modelId].cacheMatch),
  ])
}

const loadTextGenerationModel = async (
  spec: LocalLlmSpec,
  device: LocalLlmBackend,
  onProgress: ReturnType<typeof makeWorkerProgressReporter>,
): Promise<LoadedLlm> => {
  const { TextStreamer, env, pipeline } = await import('@huggingface/transformers')
  installResumableFetch(env)
  const dtype = device === 'webgpu' ? spec.webgpuDtype : spec.wasmDtype
  const generator = await pipeline('text-generation', spec.repoId, {
    device,
    dtype,
    progress_callback: onProgress,
  })
  return {
    modelId: spec.id,
    backend: device,
    dispose: async () => {
      await generator.dispose()
    },
    generate: async (messages, onToken) => {
      const thoughtState: ThoughtFilterState = { closeTag: null }
      const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (token: string) => {
          const cleaned = stripThoughtChunk(token, thoughtState)
          if (cleaned.length > 0) onToken(cleaned)
        },
      })
      const chat = messages.map((msg) => ({
        role: msg.role,
        content: spec.appendNoThink && msg.role === 'system' ? `${msg.content}\n/no_think` : msg.content,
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

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const toMultimodalChat = (messages: ReadonlyArray<ChatMessagePayload>) =>
  messages.map((msg) => {
    const imgs = msg.images ?? []
    if (imgs.length === 0) return { role: msg.role, content: msg.content }
    return {
      role: msg.role,
      content: [
        ...imgs.map(() => ({ type: 'image' as const })),
        {
          type: 'text' as const,
          text: msg.content.length > 0 ? msg.content : 'Translate all visible text in this image.',
        },
      ],
    }
  })

const loadMultimodalModel = async (
  spec: LocalLlmSpec,
  device: LocalLlmBackend,
  onProgress: ReturnType<typeof makeWorkerProgressReporter>,
): Promise<LoadedLlm> => {
  const { AutoModelForImageTextToText, AutoProcessor, RawImage, TextStreamer, env } =
    await import('@huggingface/transformers')
  installResumableFetch(env)
  const dtype = device === 'webgpu' ? spec.webgpuDtype : spec.wasmDtype
  const [processor, model] = await Promise.all([
    AutoProcessor.from_pretrained(spec.repoId, { progress_callback: onProgress }),
    AutoModelForImageTextToText.from_pretrained(spec.repoId, {
      device,
      dtype,
      progress_callback: onProgress,
    }),
  ])
  return {
    modelId: spec.id,
    backend: device,
    dispose: async () => {
      await model.dispose()
    },
    generate: async (messages, onToken) => {
      const thoughtState: ThoughtFilterState = { closeTag: null }
      const tokenizer = processor.tokenizer
      if (tokenizer === undefined) throw new Error(`${spec.label} tokenizer unavailable.`)
      const streamer = new TextStreamer(tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (token: string) => {
          const cleaned = stripThoughtChunk(token, thoughtState)
          if (cleaned.length > 0) onToken(cleaned)
        },
      })
      const imageUrls = messages.flatMap((msg) => msg.images ?? [])
      const rawImages = await Promise.all(imageUrls.map((url) => RawImage.fromURL(url)))
      const prompt = processor.apply_chat_template(toMultimodalChat(messages), {
        tokenize: false,
        add_generation_prompt: true,
      })
      const rawInputs: unknown = rawImages.length > 0 ? await processor(prompt, rawImages) : await processor(prompt)
      if (!isRecord(rawInputs)) throw new Error(`${spec.label} could not encode prompt inputs.`)
      await model.generate({
        ...rawInputs,
        max_new_tokens: 320,
        do_sample: false,
        streamer,
      })
    },
  }
}

const loadModel = async (modelId: LocalLlmId, id: string): Promise<LoadedLlm> => {
  const spec = LOCAL_LLM_SPECS[modelId]
  const preferWebGpu = await hasWebGpu()
  const backend: LocalLlmBackend = preferWebGpu ? 'webgpu' : 'wasm'
  const loadOn = (device: LocalLlmBackend) => {
    const onProgress = makeWorkerProgressReporter(id, device === 'webgpu' ? spec.webgpuBytes : spec.wasmBytes)
    return spec.kind === 'multimodal'
      ? loadMultimodalModel(spec, device, onProgress)
      : loadTextGenerationModel(spec, device, onProgress)
  }

  const loadWithFallback = async (): Promise<LoadedLlm> => {
    try {
      return await loadOn(backend)
    } catch {
      if (backend === 'wasm') throw new Error(`Could not initialize offline ${spec.label} engine.`)
      return await loadOn('wasm')
    }
  }

  const loaded = await loadWithFallback()
  await markModelReady(CACHE_NAME, modelReadyKey('llm', modelId))
  return loaded
}

const ensureLoaded = async (modelId: LocalLlmId, id: string): Promise<LoadedLlm> => {
  if (activeModelId !== undefined && activeModelId !== modelId) {
    await unloadActive()
  }
  activeModelId = modelId
  loadedPromise ??= loadModel(modelId, id).catch((error: unknown) => {
    loadedPromise = undefined
    activeModelId = undefined
    throw error
  })
  return loadedPromise
}

const handleRequest = Match.type<typeof WorkerRequest.Type>().pipe(
  Match.tag('ListCached', async ({ id }) => {
    const cachedModels = await listCachedModels()
    postWorkerMessage({ _tag: 'CachedList', id, cachedModels })
  }),
  Match.tag('Download', async ({ id, modelId }) => {
    try {
      const { backend } = await ensureLoaded(modelId, id)
      postWorkerMessage({ _tag: 'Downloaded', id, backend })
    } catch (error) {
      const fallback = `${LOCAL_LLM_SPECS[modelId].label} download failed.`
      postWorkerMessage({ _tag: 'Error', id, message: error instanceof Error ? error.message : fallback })
    }
  }),
  Match.tag('Remove', async ({ id, modelId }) => {
    await clearModelFromStorage(modelId)
    postWorkerMessage({ _tag: 'Removed', id })
  }),
  Match.tag('Generate', async ({ id, modelId, messages }) => {
    try {
      const { backend, generate } = await ensureLoaded(modelId, id)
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
