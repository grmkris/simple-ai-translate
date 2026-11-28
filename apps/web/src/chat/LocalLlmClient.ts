import {
  ProviderUnavailable,
  buildTranslatorSystemPrompt,
  toTranslationEventStream,
  type ChatRequest,
  type ChatStreamEvent,
} from '@simple-ai-translate/protocol'
import { Cause, Effect, Match, Option, Queue, Schema, Stream } from 'effect'
import { acquireReadyWorker, hasCacheEntry, makeLazyModelWorker } from '../workers/webgpu.ts'

const CACHE_NAME = 'transformers-cache'

const WorkerStreamEvent = Schema.Union([
  Schema.TaggedStruct('Delta', { id: Schema.String, text: Schema.String }),
  Schema.TaggedStruct('Done', { id: Schema.String, backend: Schema.String }),
  Schema.TaggedStruct('Error', { id: Schema.String, message: Schema.String }),
])
const decodeStreamEvent = Schema.decodeUnknownOption(WorkerStreamEvent)

export interface LocalLlmClient {
  readonly checkCached: () => Promise<boolean>
  readonly download: (onProgress?: (percent: number) => void) => Promise<void>
  readonly remove: () => Promise<void>
  readonly stream: (request: ChatRequest) => Stream.Stream<ChatStreamEvent, ProviderUnavailable>
}

export const isLocalLlmInCache = () =>
  hasCacheEntry(CACHE_NAME, (url) => url.includes('Qwen3-0.6B') && url.endsWith('.onnx'))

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

const streamWorkerDeltas = (
  worker: Worker,
  id: string,
  messages: ReadonlyArray<{ readonly role: 'system' | 'user' | 'assistant'; readonly content: string }>,
): Stream.Stream<string, ProviderUnavailable> =>
  Stream.callback<string, ProviderUnavailable>((queue) => {
    const onMessage = (event: MessageEvent<unknown>) => {
      handleWorkerStreamEvent(queue, id, event.data)
    }
    return Effect.acquireRelease(
      Effect.sync(() => {
        worker.addEventListener('message', onMessage)
        worker.postMessage({ _tag: 'Generate', id, messages }, { transfer: [] })
        return onMessage
      }),
      (registered) =>
        Effect.sync(() => {
          worker.removeEventListener('message', registered)
        }),
    )
  })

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
}): LocalLlmClient => {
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

export const makeBrowserLocalLlmClient = (): LocalLlmClient =>
  makeTextWorkerClient({
    prefix: 'llm',
    spawn: () => new Worker(new URL('./localLlm.worker.ts', import.meta.url), { type: 'module' }),
    checkCache: isLocalLlmInCache,
    notReadyReason: 'No offline translator downloaded yet.',
    imageReason: 'Photo translation requires Chrome on-device AI with image support.',
    run: (activeWorker, nextId, request) =>
      Effect.sync(() => {
        const id = nextId('gen-llm')
        const messages = [
          { role: 'system' as const, content: buildTranslatorSystemPrompt(request) },
          ...request.messages.map((turn) => ({ role: turn.role, content: turn.text })),
        ]
        return toTranslationEventStream(streamWorkerDeltas(activeWorker, id, messages), {
          model: 'qwen3-0.6b-onnx',
          source: 'local',
          fallbackLanguage: request.targetLanguage,
        })
      }),
  })
