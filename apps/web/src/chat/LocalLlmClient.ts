import {
  ProviderUnavailable,
  buildTranslatorSystemPrompt,
  toTranslationEventStream,
  type ChatRequest,
  type ChatStreamEvent,
} from '@simple-ai-translate/protocol'
import { Cause, Effect, Match, Option, Queue, Schema, Stream } from 'effect'
import {
  acquireReadyWorker,
  hasCacheEntry,
  makeLazyModelWorker,
  makeWorkerHandle,
  sendWorkerAck,
  type DownloadProgress,
} from '../workers/webgpu.ts'
import {
  LOCAL_LLM_IDS,
  LOCAL_LLM_SPECS,
  matchesLocalLlmCacheUrl,
  resolveActiveLocalLlm,
  type LocalLlmId,
} from './LocalLlmCatalog.ts'

const CACHE_NAME = 'transformers-cache'

const WorkerStreamEvent = Schema.Union([
  Schema.TaggedStruct('Delta', { id: Schema.String, text: Schema.String }),
  Schema.TaggedStruct('Done', { id: Schema.String, backend: Schema.String }),
  Schema.TaggedStruct('Error', { id: Schema.String, message: Schema.String }),
])
const decodeStreamEvent = Schema.decodeUnknownOption(WorkerStreamEvent)

export interface LocalLlmClient {
  readonly listCached: () => Promise<ReadonlyArray<LocalLlmId>>
  readonly download: (modelId: LocalLlmId, onProgress?: (progress: DownloadProgress) => void) => Promise<void>
  readonly remove: (modelId: LocalLlmId) => Promise<void>
  readonly stream: (
    request: ChatRequest,
    preferredModelId: LocalLlmId,
  ) => Stream.Stream<ChatStreamEvent, ProviderUnavailable>
}

export const listCachedLocalLlmsInCache = async (): Promise<ReadonlyArray<LocalLlmId>> => {
  const checks = await Promise.all(
    LOCAL_LLM_IDS.map(async (modelId) => ({
      modelId,
      cached: await hasCacheEntry(CACHE_NAME, (url) => matchesLocalLlmCacheUrl(modelId, url) && url.endsWith('.onnx')),
    })),
  )
  return checks.filter((entry) => entry.cached).map((entry) => entry.modelId)
}

const handleWorkerStreamEvent = (
  queue: Queue.Enqueue<string, ProviderUnavailable | Cause.Done>,
  id: string,
  data: unknown,
) => {
  const parsed = decodeStreamEvent(data)
  if (Option.isNone(parsed) || parsed.value.id !== id) return
  Match.value(parsed.value).pipe(
    Match.tag('Delta', ({ text }) => {
      Queue.offerUnsafe(queue, text)
    }),
    Match.tag('Done', () => {
      Queue.endUnsafe(queue)
    }),
    Match.tag('Error', ({ message }) => {
      Queue.failCauseUnsafe(queue, Cause.fail(new ProviderUnavailable({ reason: message })))
    }),
    Match.exhaustive,
  )
}

interface WorkerChatMessage {
  readonly role: 'system' | 'user' | 'assistant'
  readonly content: string
  readonly images?: ReadonlyArray<string>
}

const streamWorkerDeltas = (
  worker: Worker,
  id: string,
  modelId: LocalLlmId,
  messages: ReadonlyArray<WorkerChatMessage>,
): Stream.Stream<string, ProviderUnavailable> =>
  Stream.callback<string, ProviderUnavailable>((queue) => {
    const onMessage = (event: MessageEvent<unknown>) => {
      handleWorkerStreamEvent(queue, id, event.data)
    }
    return Effect.acquireRelease(
      Effect.sync(() => {
        worker.addEventListener('message', onMessage)
        worker.postMessage({ _tag: 'Generate', id, modelId, messages }, { transfer: [] })
        return onMessage
      }),
      (registered) =>
        Effect.sync(() => {
          worker.removeEventListener('message', registered)
        }),
    )
  })

export interface SingleWorkerClient {
  readonly checkCached: () => Promise<boolean>
  readonly download: (onProgress?: (progress: DownloadProgress) => void) => Promise<void>
  readonly remove: () => Promise<void>
  readonly stream: (request: ChatRequest) => Stream.Stream<ChatStreamEvent, ProviderUnavailable>
}

export const makeTextWorkerClient = (options: {
  readonly prefix: string
  readonly spawn: () => Worker
  readonly checkCache: () => Promise<boolean>
  readonly notReadyReason: string
  readonly imageReason: string
  readonly run: (
    worker: Worker,
    nextId: (prefix: string) => string,
    request: ChatRequest,
  ) => Effect.Effect<Stream.Stream<ChatStreamEvent, ProviderUnavailable>, ProviderUnavailable>
}): SingleWorkerClient => {
  const handle = makeLazyModelWorker(options)
  return {
    checkCached: handle.checkCached,
    download: handle.download,
    remove: handle.remove,
    stream: (request) =>
      Stream.unwrap(
        Effect.gen(function* () {
          const activeWorker = yield* acquireReadyWorker(handle, {
            hasImages: request.messages.some((turn) => turn.images.length > 0),
            notReadyReason: options.notReadyReason,
            imageReason: options.imageReason,
          }).pipe(Effect.mapError((reason) => new ProviderUnavailable({ reason })))
          return yield* options.run(activeWorker, handle.nextId, request)
        }),
      ),
  }
}

export const makeBrowserLocalLlmClient = (): LocalLlmClient => {
  const { nextId, ensureWorker } = makeWorkerHandle(
    () => new Worker(new URL('./localLlm.worker.ts', import.meta.url), { type: 'module' }),
  )
  let cachedSet = new Set<LocalLlmId>()

  const listCached = async (): Promise<ReadonlyArray<LocalLlmId>> => {
    const found = await listCachedLocalLlmsInCache()
    cachedSet = new Set([...cachedSet, ...found])
    return LOCAL_LLM_IDS.filter((id) => cachedSet.has(id))
  }

  return {
    listCached,
    download: async (modelId, onProgress) => {
      const id = nextId(`dl-${modelId}`)
      await sendWorkerAck(ensureWorker(), id, { _tag: 'Download', id, modelId }, onProgress)
      cachedSet.add(modelId)
    },
    remove: async (modelId) => {
      if (typeof Worker === 'undefined') return
      const id = nextId(`rm-${modelId}`)
      await sendWorkerAck(ensureWorker(), id, { _tag: 'Remove', id, modelId })
      cachedSet.delete(modelId)
    },
    stream: (request, preferredModelId) =>
      Stream.unwrap(
        Effect.gen(function* () {
          const cached = yield* Effect.promise(listCached)
          const activeModelId = resolveActiveLocalLlm(preferredModelId, cached)
          if (activeModelId === undefined) {
            return yield* Effect.fail(new ProviderUnavailable({ reason: 'No offline AI model downloaded yet.' }))
          }
          const spec = LOCAL_LLM_SPECS[activeModelId]
          const hasImages = request.messages.some((turn) => turn.images.length > 0)
          if (hasImages && !spec.supportsImages) {
            return yield* Effect.fail(
              new ProviderUnavailable({
                reason: 'Photo translation requires Gemma 4 E2B (in Models) or Chrome on-device AI.',
              }),
            )
          }
          const activeWorker = yield* Effect.try({
            try: ensureWorker,
            catch: () => new ProviderUnavailable({ reason: 'Web Workers are unavailable in this browser.' }),
          })
          const id = nextId(`gen-${activeModelId}`)
          const messages: ReadonlyArray<WorkerChatMessage> = [
            { role: 'system', content: buildTranslatorSystemPrompt(request) },
            ...request.messages.map((turn) => ({
              role: turn.role,
              content: turn.text,
              ...(spec.supportsImages && turn.images.length > 0
                ? { images: turn.images.map((img) => img.dataUrl) }
                : {}),
            })),
          ]
          return toTranslationEventStream(streamWorkerDeltas(activeWorker, id, activeModelId, messages), {
            model: spec.modelTag,
            source: 'local',
            fallbackLanguage: request.targetLanguage,
          })
        }),
      ),
  }
}
