import { Effect, Match, Option, Queue, Schema, Stream } from 'effect'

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

const WorkerProgressEvent = Schema.TaggedStruct('Progress', {
  id: Schema.String,
  percent: Schema.Number,
})
const decodeWorkerProgress = Schema.decodeUnknownOption(WorkerProgressEvent)

export const requestWorker = <T>(
  worker: Worker,
  id: string,
  message: unknown,
  match: (data: unknown) => T | undefined,
  transfer: Transferable[] = [],
  onProgress?: (percent: number) => void,
): Promise<T> =>
  new Promise((resolve, reject) => {
    const handleMessage = (event: MessageEvent<unknown>) => {
      if (onProgress !== undefined) {
        const progress = decodeWorkerProgress(event.data)
        if (Option.isSome(progress) && progress.value.id === id) {
          onProgress(progress.value.percent)
          return
        }
      }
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

export const sendWorkerAck = (
  worker: Worker,
  id: string,
  message: unknown,
  onProgress?: (percent: number) => void,
): Promise<void> =>
  requestWorker(
    worker,
    id,
    message,
    (data) => {
      const done = decodeWorkerAck(data)
      return Option.isSome(done) && done.value.id === id ? true : undefined
    },
    [],
    onProgress,
  ).then(() => undefined)

export interface LazyModelWorker {
  readonly nextId: (prefix: string) => string
  readonly ensureWorker: () => Worker
  readonly checkCached: () => Promise<boolean>
  readonly isReady: () => Promise<boolean>
  readonly download: (onProgress?: (percent: number) => void) => Promise<void>
  readonly remove: () => Promise<void>
}

export const makeWorkerHandle = (spawn: () => Worker) => {
  let worker: Worker | undefined
  let sequence = 0
  return {
    nextId: (prefix: string) => {
      sequence += 1
      return `${prefix}-${String(sequence)}`
    },
    ensureWorker: (): Worker => {
      if (typeof Worker === 'undefined') throw new Error('Web Workers are unavailable in this browser.')
      worker ??= spawn()
      return worker
    },
  }
}

export const makeLazyModelWorker = (options: {
  readonly prefix: string
  readonly spawn: () => Worker
  readonly checkCache: () => Promise<boolean>
}): LazyModelWorker => {
  const { nextId, ensureWorker } = makeWorkerHandle(options.spawn)
  let cached = false

  const checkCached = async (): Promise<boolean> => {
    cached = await options.checkCache()
    return cached
  }

  return {
    nextId,
    ensureWorker,
    checkCached,
    isReady: async () => cached || checkCached(),
    download: async (onProgress) => {
      const id = nextId(`dl-${options.prefix}`)
      await sendWorkerAck(ensureWorker(), id, { _tag: 'Download', id }, onProgress)
      cached = true
    },
    remove: async () => {
      if (typeof Worker === 'undefined') return
      const id = nextId(`rm-${options.prefix}`)
      await sendWorkerAck(ensureWorker(), id, { _tag: 'Remove', id })
      cached = false
    },
  }
}

export const acquireReadyWorker = (
  handle: LazyModelWorker,
  options: { readonly hasImages: boolean; readonly notReadyReason: string; readonly imageReason: string },
): Effect.Effect<Worker, string> =>
  Effect.gen(function* () {
    if (!(yield* Effect.promise(handle.isReady))) return yield* Effect.fail(options.notReadyReason)
    if (options.hasImages) return yield* Effect.fail(options.imageReason)
    return yield* Effect.try({
      try: handle.ensureWorker,
      catch: () => 'Web Workers are unavailable in this browser.',
    })
  })

export const makeListenerStream = <T>(listeners: Set<(value: T) => void>): Stream.Stream<T> =>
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

export const postWorkerMessage = (message: unknown) => {
  globalThis.postMessage(message, { transfer: [] })
}

export interface ProgressInfo {
  readonly status?: string
  readonly file?: string
  readonly loaded?: number
  readonly total?: number
  readonly progress?: number
}

const hasByteCounts = (
  info: ProgressInfo,
): info is { readonly file: string; readonly loaded: number; readonly total: number } =>
  info.file !== undefined && typeof info.loaded === 'number' && typeof info.total === 'number' && info.total > 0

const sumProgressEntries = (entries: Iterable<{ readonly loaded: number; readonly total: number }>) => {
  let loaded = 0
  let total = 0
  for (const entry of entries) {
    loaded += entry.loaded
    total += entry.total
  }
  return { loaded, total }
}

export const createByteProgressTracker = (expectedBytes = 0) => {
  const progressMap = new Map<string, { loaded: number; total: number }>()
  let lastPercent = -1

  const emitMonotonic = (raw: number): number | null => {
    const next = Math.min(99, Math.max(lastPercent, Math.round(raw)))
    if (next === lastPercent) return null
    lastPercent = next
    return next
  }

  return (info: ProgressInfo): number | null => {
    if (info.status === 'progress_total') return null
    if (hasByteCounts(info)) {
      progressMap.set(info.file, { loaded: Math.min(info.loaded, info.total), total: info.total })
      const { loaded, total } = sumProgressEntries(progressMap.values())
      const denominator = Math.max(total, expectedBytes)
      return denominator > 0 ? emitMonotonic((loaded / denominator) * 100) : null
    }
    if (expectedBytes === 0 && info.status === 'progress' && typeof info.progress === 'number') {
      return emitMonotonic(info.progress)
    }
    return null
  }
}

export const makeWorkerProgressReporter = (id: string, expectedBytes = 0) => {
  const track = createByteProgressTracker(expectedBytes)
  return (info: ProgressInfo) => {
    const percent = track(info)
    if (percent !== null) {
      postWorkerMessage({ _tag: 'Progress', id, percent })
    }
  }
}

export type WorkerCacheMetaRequest =
  | { readonly _tag: 'CheckCached'; readonly id: string }
  | { readonly _tag: 'Download'; readonly id: string }
  | { readonly _tag: 'Remove'; readonly id: string }

export const handleWorkerCacheMeta = (
  req: WorkerCacheMetaRequest,
  hooks: {
    readonly isCached: () => Promise<boolean>
    readonly ensureLoaded: (id: string) => Promise<{ readonly backend: string }>
    readonly clear: () => Promise<void>
    readonly downloadError: string
  },
): Promise<void> =>
  Match.value(req).pipe(
    Match.tag('CheckCached', async ({ id }) => {
      postWorkerMessage({ _tag: 'Cached', id, cached: await hooks.isCached() })
    }),
    Match.tag('Download', async ({ id }) => {
      try {
        const { backend } = await hooks.ensureLoaded(id)
        postWorkerMessage({ _tag: 'Downloaded', id, backend })
      } catch (error) {
        postWorkerMessage({ _tag: 'Error', id, message: error instanceof Error ? error.message : hooks.downloadError })
      }
    }),
    Match.tag('Remove', async ({ id }) => {
      await hooks.clear()
      postWorkerMessage({ _tag: 'Removed', id })
    }),
    Match.exhaustive,
  )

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
