import { Option, Schema } from 'effect'

const WorkerAckEvent = Schema.Union([
  Schema.TaggedStruct('Downloaded', { id: Schema.String }),
  Schema.TaggedStruct('Removed', { id: Schema.String }),
])
const decodeWorkerAck = Schema.decodeUnknownOption(WorkerAckEvent)

const WorkerErrorEvent = Schema.TaggedStruct('Error', {
  id: Schema.String,
  message: Schema.String,
})
const decodeWorkerError = Schema.decodeUnknownOption(WorkerErrorEvent)

export const requestWorker = <T>(
  worker: Worker,
  id: string,
  message: unknown,
  match: (data: unknown) => T | undefined,
  transfer: Transferable[] = [],
): Promise<T> =>
  new Promise((resolve, reject) => {
    const handleMessage = (event: MessageEvent<unknown>) => {
      const matched = match(event.data)
      if (matched !== undefined) {
        worker.removeEventListener('message', handleMessage)
        resolve(matched)
        return
      }
      const err = decodeWorkerError(event.data)
      if (Option.isSome(err) && err.value.id === id) {
        worker.removeEventListener('message', handleMessage)
        reject(new Error(err.value.message))
      }
    }
    worker.addEventListener('message', handleMessage)
    worker.postMessage(message, transfer)
  })

export const sendWorkerAck = (worker: Worker, id: string, message: unknown): Promise<void> =>
  requestWorker(worker, id, message, (data) => {
    const done = decodeWorkerAck(data)
    return Option.isSome(done) && done.value.id === id ? true : undefined
  }).then(() => undefined)

export const bindWorkerHandler = <Req>(
  decode: (value: unknown) => Option.Option<Req>,
  dispatch: (request: Req) => Promise<void>,
) => {
  globalThis.addEventListener('message', (event: MessageEvent<unknown>) => {
    const parsed = decode(event.data)
    if (Option.isNone(parsed)) return
    dispatch(parsed.value).catch(() => undefined)
  })
}

const hasRequestAdapter = (value: unknown): value is { readonly requestAdapter: () => Promise<unknown> } =>
  typeof value === 'object' && value !== null && 'requestAdapter' in value && typeof value.requestAdapter === 'function'

export const hasWebGpu = async (): Promise<boolean> => {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) return false
  const candidate: unknown = navigator.gpu
  if (!hasRequestAdapter(candidate)) return false
  try {
    return (await candidate.requestAdapter()) !== null
  } catch {
    return false
  }
}

export const hasCacheEntry = async (cacheName: string, predicate: (url: string) => boolean): Promise<boolean> => {
  if (typeof caches === 'undefined') return false
  try {
    const cache = await caches.open(cacheName)
    const keys = await cache.keys()
    return keys.some((req) => predicate(req.url))
  } catch {
    return false
  }
}

export const deleteCacheEntries = async (cacheName: string, predicate: (url: string) => boolean): Promise<void> => {
  if (typeof caches === 'undefined') return
  try {
    const cache = await caches.open(cacheName)
    const keys = await cache.keys()
    for (const req of keys) {
      if (predicate(req.url)) {
        await cache.delete(req)
      }
    }
  } catch {
    return
  }
}

const isAsyncIterableKeys = (value: unknown): value is { readonly keys: () => AsyncIterable<string> } =>
  typeof value === 'object' && value !== null && 'keys' in value && typeof value.keys === 'function'

export const listStoredPiperIds = async (): Promise<ReadonlyArray<string>> => {
  if (
    typeof navigator === 'undefined' ||
    !('storage' in navigator) ||
    typeof navigator.storage.getDirectory !== 'function'
  ) {
    return []
  }
  try {
    const root = await navigator.storage.getDirectory()
    const dir = await root.getDirectoryHandle('piper')
    if (!isAsyncIterableKeys(dir)) return []
    const ids: string[] = []
    for await (const name of dir.keys()) {
      if (name.endsWith('.onnx')) {
        const key = name.slice(0, -'.onnx'.length)
        if (key.length > 0) ids.push(key)
      }
    }
    return ids
  } catch {
    return []
  }
}
