import {
  ProviderUnavailable,
  buildTranslatorSystemPrompt,
  toTranslationEventStream,
  type ChatRequest,
  type ChatStreamEvent,
} from '@simple-ai-translate/protocol'
import { Cause, Effect, Match, Option, Queue, Schema, Stream } from 'effect'
import { hasCacheEntry, sendWorkerAck } from '../workers/webgpu.ts'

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

export const makeBrowserLocalLlmClient = (): LocalLlmClient => {
  let worker: Worker | undefined
  let cached = false
  let sequence = 0

  const nextId = (prefix: string) => {
    sequence += 1
    return `${prefix}-${String(sequence)}`
  }

  const ensureWorker = (): Worker => {
    if (typeof Worker === 'undefined') {
      throw new Error('Web Workers are unavailable in this browser.')
    }
    worker ??= new Worker(new URL('./localLlm.worker.ts', import.meta.url), { type: 'module' })
    return worker
  }

  const checkCached = async (): Promise<boolean> => {
    cached = await isLocalLlmInCache()
    return cached
  }

  return {
    checkCached,
    download: async (onProgress) => {
      const id = nextId('dl-llm')
      await sendWorkerAck(ensureWorker(), id, { _tag: 'Download', id }, onProgress)
      cached = true
    },
    remove: async () => {
      if (typeof Worker === 'undefined') return
      const id = nextId('rm-llm')
      await sendWorkerAck(ensureWorker(), id, { _tag: 'Remove', id })
      cached = false
    },
    stream: (request) =>
      Stream.unwrap(
        Effect.gen(function* () {
          const isReady = cached || (yield* Effect.promise(checkCached))
          if (!isReady) {
            return yield* new ProviderUnavailable({ reason: 'Offline translator model is not downloaded yet.' })
          }
          if (request.messages.some((turn) => turn.images.length > 0)) {
            return yield* new ProviderUnavailable({
              reason: 'Photo translation requires Chrome on-device AI with image support.',
            })
          }
          const activeWorker = yield* Effect.try({
            try: ensureWorker,
            catch: () => new ProviderUnavailable({ reason: 'Web Workers are unavailable in this browser.' }),
          })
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
      ),
  }
}
