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

export const DownloadPhase = Schema.Literals(['starting', 'downloading', 'preparing'])
export type DownloadPhase = typeof DownloadPhase.Type

export const DownloadProgress = Schema.Struct({
  percent: Schema.Number,
  loadedBytes: Schema.Number,
  totalBytes: Schema.Number,
  bytesPerSec: Schema.Number,
  phase: DownloadPhase,
})
export type DownloadProgress = typeof DownloadProgress.Type

export const STARTING_DOWNLOAD_PROGRESS: DownloadProgress = {
  percent: 0,
  loadedBytes: 0,
  totalBytes: 0,
  bytesPerSec: 0,
  phase: 'starting',
}

const WorkerProgressEvent = Schema.TaggedStruct('Progress', {
  id: Schema.String,
  percent: Schema.Number,
  loadedBytes: Schema.Number,
  totalBytes: Schema.Number,
  bytesPerSec: Schema.Number,
  phase: DownloadPhase,
})
const decodeWorkerProgress = Schema.decodeUnknownOption(WorkerProgressEvent)

export const requestWorker = <T>(
  worker: Worker,
  id: string,
  message: unknown,
  match: (data: unknown) => T | undefined,
  transfer: Transferable[] = [],
  onProgress?: (progress: DownloadProgress) => void,
): Promise<T> =>
  new Promise((resolve, reject) => {
    const handleMessage = (event: MessageEvent<unknown>) => {
      if (onProgress !== undefined) {
        const progress = decodeWorkerProgress(event.data)
        if (Option.isSome(progress) && progress.value.id === id) {
          onProgress({
            percent: progress.value.percent,
            loadedBytes: progress.value.loadedBytes,
            totalBytes: progress.value.totalBytes,
            bytesPerSec: progress.value.bytesPerSec,
            phase: progress.value.phase,
          })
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
  onProgress?: (progress: DownloadProgress) => void,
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
  readonly download: (onProgress?: (progress: DownloadProgress) => void) => Promise<void>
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

const formatMb = (bytes: number): string => {
  const mb = bytes / 1_000_000
  return mb >= 100 ? String(Math.round(mb)) : mb.toFixed(1)
}

const formatEta = (seconds: number): string => {
  const rounded = Math.max(1, Math.round(seconds))
  if (rounded < 60) return `~${String(rounded)}s left`
  const mins = Math.floor(rounded / 60)
  const rem = rounded % 60
  return rem > 0 ? `~${String(mins)}m ${String(rem)}s left` : `~${String(mins)}m left`
}

const formatSpeed = (bytesPerSec: number): string => {
  if (bytesPerSec >= 1_000_000) return `${(bytesPerSec / 1_000_000).toFixed(1)} MB/s`
  return `${String(Math.round(bytesPerSec / 1_000))} KB/s`
}

export const formatDownloadTelemetry = (progress: DownloadProgress): string => {
  if (progress.phase === 'preparing') return 'Preparing model on device…'
  if (progress.phase === 'starting' || progress.totalBytes <= 0) return 'Connecting…'
  const sizePart = `${formatMb(progress.loadedBytes)} / ${formatMb(progress.totalBytes)} MB`
  if (progress.bytesPerSec < 1_000) return sizePart
  const speedPart = formatSpeed(progress.bytesPerSec)
  const remaining = Math.max(0, progress.totalBytes - progress.loadedBytes)
  const etaPart = remaining > 0 ? formatEta(remaining / progress.bytesPerSec) : null
  return etaPart !== null ? `${sizePart} · ${speedPart} · ${etaPart}` : `${sizePart} · ${speedPart}`
}

export const createByteProgressTracker = (expectedBytes = 0, nowFn: () => number = () => Date.now()) => {
  const progressMap = new Map<string, { loaded: number; total: number }>()
  let lastPercent = -1
  let lastEmitAt = 0
  let lastLoaded = 0
  let lastSampleAt = 0
  let smoothedBps = 0

  const sampleSpeed = (loaded: number, now: number) => {
    if (lastSampleAt === 0) {
      lastSampleAt = now
      lastLoaded = loaded
      return
    }
    const dtMs = now - lastSampleAt
    const dBytes = loaded - lastLoaded
    if (dtMs < 180 || dBytes <= 0) return
    const instant = (dBytes * 1000) / dtMs
    if (instant <= 200_000_000) {
      smoothedBps = smoothedBps === 0 ? instant : smoothedBps * 0.72 + instant * 0.28
    }
    lastSampleAt = now
    lastLoaded = loaded
  }

  return (info: ProgressInfo): DownloadProgress | null => {
    if (info.status === 'progress_total' || !hasByteCounts(info)) return null
    progressMap.set(info.file, { loaded: Math.min(info.loaded, info.total), total: info.total })
    const { loaded, total } = sumProgressEntries(progressMap.values())
    const denominator = Math.max(total, expectedBytes)
    if (denominator <= 0) return null
    const now = nowFn()
    sampleSpeed(loaded, now)
    const percent = Math.min(99, Math.max(lastPercent, Math.round((loaded / denominator) * 100)))
    const phase: DownloadPhase = loaded >= denominator * 0.995 || percent >= 99 ? 'preparing' : 'downloading'
    const shouldEmit = percent !== lastPercent || phase === 'preparing' || now - lastEmitAt >= 240
    if (!shouldEmit) return null
    lastPercent = percent
    lastEmitAt = now
    return {
      percent,
      loadedBytes: Math.min(loaded, denominator),
      totalBytes: denominator,
      bytesPerSec: Math.round(smoothedBps),
      phase,
    }
  }
}

export const makeWorkerProgressReporter = (id: string, expectedBytes = 0) => {
  const track = createByteProgressTracker(expectedBytes)
  return (info: ProgressInfo) => {
    const progress = track(info)
    if (progress !== null) {
      postWorkerMessage({ _tag: 'Progress', id, ...progress })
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

const MODEL_READY_PREFIX = 'https://model-ready.local/'

export const modelReadyKey = (kind: 'llm' | 'fast-translate' | 'whisper', id?: string): string =>
  id !== undefined ? `${kind}/${id}` : kind

export const markModelReady = async (cacheName: string, key: string): Promise<void> => {
  if (typeof caches === 'undefined') return
  try {
    const cache = await caches.open(cacheName)
    await cache.put(`${MODEL_READY_PREFIX}${key}`, new Response('ready', { status: 200 }))
  } catch {
    return
  }
}

export const clearModelReady = async (cacheName: string, key: string): Promise<void> => {
  if (typeof caches === 'undefined') return
  try {
    const cache = await caches.open(cacheName)
    await cache.delete(`${MODEL_READY_PREFIX}${key}`)
  } catch {
    return
  }
}

export const isModelMarkedReady = async (cacheName: string, key: string): Promise<boolean> => {
  if (typeof caches === 'undefined') return false
  try {
    const cache = await caches.open(cacheName)
    return (await cache.match(`${MODEL_READY_PREFIX}${key}`)) !== undefined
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
