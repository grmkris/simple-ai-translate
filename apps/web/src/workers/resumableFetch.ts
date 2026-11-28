const PARTIALS_ROOT = 'model-partials'
const CHUNK_SIZE = 4 * 1024 * 1024
const MIN_CHUNKED_BYTES = 12 * 1024 * 1024
const PARALLEL_CHUNKS = 4
const MAX_CHUNK_RETRIES = 2

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>

export interface ChunkStore {
  readonly readChunk: (index: number, expectedLength: number) => Promise<Uint8Array | null>
  readonly writeChunk: (index: number, data: Uint8Array) => Promise<void>
  readonly clear: () => Promise<void>
}

interface SyncAccessHandleLike {
  readonly truncate: (newSize: number) => void
  readonly write: (buffer: Uint8Array, options?: { readonly at?: number }) => number
  readonly flush: () => void
  readonly close: () => void
}

interface FileHandleWithSync extends FileSystemFileHandle {
  readonly createSyncAccessHandle?: () => Promise<SyncAccessHandleLike>
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const hasAsyncEntries = (
  value: unknown,
): value is {
  readonly keys: () => AsyncIterable<string>
  readonly removeEntry: (name: string, options?: { readonly recursive?: boolean }) => Promise<void>
} => isRecord(value) && typeof value['keys'] === 'function' && typeof value['removeEntry'] === 'function'

const toSafeDirName = (url: string, totalBytes: number): string => {
  try {
    const parsed = new URL(url)
    const slug = parsed.pathname.replace(/[^a-zA-Z0-9._-]+/gu, '_').slice(-110)
    return `${slug}_${String(totalBytes)}`
  } catch {
    return `file_${String(totalBytes)}`
  }
}

const chunkFileName = (index: number): string => `part-${String(index).padStart(5, '0')}`

const writeFileBytes = async (handle: FileHandleWithSync, data: Uint8Array): Promise<void> => {
  if (typeof handle.createSyncAccessHandle === 'function') {
    const access = await handle.createSyncAccessHandle()
    try {
      access.truncate(0)
      access.write(data, { at: 0 })
      access.flush()
    } finally {
      access.close()
    }
    return
  }
  if (typeof handle.createWritable === 'function') {
    const writable = await handle.createWritable()
    const copy = new Uint8Array(data.byteLength)
    copy.set(data)
    await writable.write(copy)
    await writable.close()
  }
}

const openOpfsChunkStore = async (dirName: string): Promise<ChunkStore | null> => {
  if (
    typeof navigator === 'undefined' ||
    !('storage' in navigator) ||
    typeof navigator.storage.getDirectory !== 'function'
  ) {
    return null
  }
  try {
    const root = await navigator.storage.getDirectory()
    const partials = await root.getDirectoryHandle(PARTIALS_ROOT, { create: true })
    const dir = await partials.getDirectoryHandle(dirName, { create: true })
    return {
      readChunk: async (index, expectedLength) => {
        try {
          const handle = await dir.getFileHandle(chunkFileName(index))
          const file = await handle.getFile()
          if (file.size !== expectedLength) return null
          return new Uint8Array(await file.arrayBuffer())
        } catch {
          return null
        }
      },
      writeChunk: async (index, data) => {
        try {
          const handle: FileHandleWithSync = await dir.getFileHandle(chunkFileName(index), { create: true })
          await writeFileBytes(handle, data)
        } catch {
          return
        }
      },
      clear: async () => {
        try {
          await partials.removeEntry(dirName, { recursive: true })
        } catch {
          return
        }
      },
    }
  } catch {
    return null
  }
}

export const clearPartialDownloads = async (matchFragment: string): Promise<void> => {
  if (
    typeof navigator === 'undefined' ||
    !('storage' in navigator) ||
    typeof navigator.storage.getDirectory !== 'function'
  ) {
    return
  }
  try {
    const root = await navigator.storage.getDirectory()
    const partials = await root.getDirectoryHandle(PARTIALS_ROOT)
    if (!hasAsyncEntries(partials)) return
    for await (const name of partials.keys()) {
      if (name.includes(matchFragment)) {
        await partials.removeEntry(name, { recursive: true }).catch(() => undefined)
      }
    }
  } catch {
    return
  }
}

const extractUrlString = (input: string | URL): string => (typeof input === 'string' ? input : input.toString())

const hasRangeHeader = (init?: RequestInit): boolean =>
  init?.headers !== undefined && new Headers(init.headers).has('range')

const isLargeModelUrl = (url: string): boolean => {
  if (!url.startsWith('http://') && !url.startsWith('https://')) return false
  try {
    const pathname = new URL(url).pathname
    return pathname.endsWith('.onnx') || pathname.endsWith('.onnx_data')
  } catch {
    return false
  }
}

const parseTotalFromContentRange = (header: string | null): number | null => {
  if (header === null) return null
  const match = /\/(\d+)$/u.exec(header.trim())
  if (match === null) return null
  const total = Number(match[1])
  return Number.isFinite(total) && total > 0 ? total : null
}

const probeRangeSupport = async (
  baseFetch: FetchLike,
  url: string,
  baseHeaders: Headers,
  signal?: AbortSignal | null,
): Promise<{ readonly totalBytes: number; readonly contentType: string } | null> => {
  const headers = new Headers(baseHeaders)
  headers.set('Range', 'bytes=0-0')
  const res = await baseFetch(url, { method: 'GET', headers, cache: 'no-store', ...(signal ? { signal } : {}) })
  if (res.status !== 206) {
    await res.body?.cancel().catch(() => undefined)
    return null
  }
  const totalBytes = parseTotalFromContentRange(res.headers.get('content-range'))
  const contentType = res.headers.get('content-type') ?? 'application/octet-stream'
  await res.body?.cancel().catch(() => undefined)
  if (totalBytes === null) return null
  return { totalBytes, contentType }
}

const fetchSingleChunkAttempt = async (
  baseFetch: FetchLike,
  url: string,
  baseHeaders: Headers,
  start: number,
  end: number,
  expectedLength: number,
  signal?: AbortSignal | null,
): Promise<Uint8Array> => {
  const headers = new Headers(baseHeaders)
  headers.set('Range', `bytes=${String(start)}-${String(end)}`)
  const res = await baseFetch(url, { method: 'GET', headers, cache: 'no-store', ...(signal ? { signal } : {}) })
  if (res.status !== 206 && res.status !== 200) {
    throw new Error(`Chunk fetch failed with HTTP ${String(res.status)}`)
  }
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.byteLength !== expectedLength) {
    throw new Error(`Incomplete chunk: expected ${String(expectedLength)} bytes, got ${String(bytes.byteLength)}`)
  }
  return bytes
}

const fetchRangeChunk = async (
  baseFetch: FetchLike,
  url: string,
  baseHeaders: Headers,
  start: number,
  end: number,
  signal?: AbortSignal | null,
): Promise<Uint8Array> => {
  const expectedLength = end - start + 1
  let lastError: unknown
  for (let attempt = 0; attempt <= MAX_CHUNK_RETRIES; attempt += 1) {
    try {
      return await fetchSingleChunkAttempt(baseFetch, url, baseHeaders, start, end, expectedLength, signal)
    } catch (error) {
      lastError = error
      if (signal?.aborted === true) throw error
      if (attempt < MAX_CHUNK_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Failed to download model chunk.')
}

interface ChunkedStreamOptions {
  readonly baseFetch: FetchLike
  readonly url: string
  readonly baseHeaders: Headers
  readonly totalBytes: number
  readonly chunkSize: number
  readonly concurrency: number
  readonly store: ChunkStore | null
  readonly signal?: AbortSignal | null
}

const loadOrFetchChunk = async (options: ChunkedStreamOptions, index: number): Promise<Uint8Array> => {
  const start = index * options.chunkSize
  const end = Math.min(options.totalBytes - 1, start + options.chunkSize - 1)
  const expectedLength = end - start + 1
  if (options.store !== null) {
    const cached = await options.store.readChunk(index, expectedLength)
    if (cached !== null) return cached
  }
  const downloaded = await fetchRangeChunk(
    options.baseFetch,
    options.url,
    options.baseHeaders,
    start,
    end,
    options.signal,
  )
  if (options.store !== null) {
    await options.store.writeChunk(index, downloaded)
  }
  return downloaded
}

interface ChunkStreamState {
  readonly options: ChunkedStreamOptions
  readonly totalChunks: number
  readonly ready: Map<number, Uint8Array>
  readonly inFlight: Set<number>
  nextToSchedule: number
  nextToEmit: number
  cancelled: boolean
  failed: boolean
}

const flushReadyChunks = (
  state: ChunkStreamState,
  controller: ReadableStreamDefaultController<Uint8Array>,
): boolean => {
  while (state.ready.has(state.nextToEmit)) {
    const chunk = state.ready.get(state.nextToEmit)
    state.ready.delete(state.nextToEmit)
    if (chunk !== undefined) controller.enqueue(chunk)
    state.nextToEmit += 1
  }
  if (state.nextToEmit < state.totalChunks) return false
  controller.close()
  state.options.store?.clear().catch(() => undefined)
  return true
}

const dispatchChunk = async (
  state: ChunkStreamState,
  controller: ReadableStreamDefaultController<Uint8Array>,
  index: number,
  onProgress: () => void,
): Promise<void> => {
  try {
    const bytes = await loadOrFetchChunk(state.options, index)
    state.inFlight.delete(index)
    if (state.cancelled || state.failed) return
    state.ready.set(index, bytes)
    onProgress()
  } catch (error) {
    state.inFlight.delete(index)
    if (state.cancelled || state.failed) return
    state.failed = true
    controller.error(error)
  }
}

const createChunkedReadableStream = (options: ChunkedStreamOptions): ReadableStream<Uint8Array> => {
  const state: ChunkStreamState = {
    options,
    totalChunks: Math.ceil(options.totalBytes / options.chunkSize),
    ready: new Map<number, Uint8Array>(),
    inFlight: new Set<number>(),
    nextToSchedule: 0,
    nextToEmit: 0,
    cancelled: false,
    failed: false,
  }

  return new ReadableStream<Uint8Array>({
    start(controller) {
      const pump = () => {
        if (state.cancelled || state.failed) return
        if (flushReadyChunks(state, controller)) return
        const windowLimit = state.nextToEmit + options.concurrency
        while (
          state.nextToSchedule < state.totalChunks &&
          state.nextToSchedule < windowLimit &&
          state.inFlight.size < options.concurrency
        ) {
          const idx = state.nextToSchedule
          state.nextToSchedule += 1
          state.inFlight.add(idx)
          dispatchChunk(state, controller, idx, pump).catch(() => undefined)
        }
      }
      pump()
    },
    cancel() {
      state.cancelled = true
      state.ready.clear()
    },
  })
}

export const makeResumableFetch = (options: {
  readonly baseFetch: FetchLike
  readonly openStore?: (dirName: string) => Promise<ChunkStore | null>
  readonly chunkSize?: number
  readonly minChunkedBytes?: number
  readonly concurrency?: number
}): FetchLike => {
  const openStore = options.openStore ?? openOpfsChunkStore
  const chunkSize = options.chunkSize ?? CHUNK_SIZE
  const minChunkedBytes = options.minChunkedBytes ?? MIN_CHUNKED_BYTES
  const concurrency = options.concurrency ?? PARALLEL_CHUNKS

  return async (input, init) => {
    const method = (init?.method ?? 'GET').toUpperCase()
    const url = extractUrlString(input)
    if (method !== 'GET' || hasRangeHeader(init) || !isLargeModelUrl(url)) {
      return options.baseFetch(input, init)
    }
    const baseHeaders = new Headers(init?.headers)
    const probe = await probeRangeSupport(options.baseFetch, url, baseHeaders, init?.signal).catch(() => null)
    if (probe === null || probe.totalBytes < minChunkedBytes) {
      return options.baseFetch(input, init)
    }
    const store = await openStore(toSafeDirName(url, probe.totalBytes))
    const stream = createChunkedReadableStream({
      baseFetch: options.baseFetch,
      url,
      baseHeaders,
      totalBytes: probe.totalBytes,
      chunkSize,
      concurrency,
      store,
      ...(init?.signal !== undefined ? { signal: init.signal } : {}),
    })
    return new Response(stream, {
      status: 200,
      headers: {
        'content-type': probe.contentType,
        'content-length': String(probe.totalBytes),
      },
    })
  }
}

let installedEnv: object | undefined

export const installResumableFetch = (env: { fetch?: FetchLike }): void => {
  if (installedEnv === env) return
  const baseFetch: FetchLike = env.fetch ?? ((input, init) => globalThis.fetch(input, init))
  env.fetch = makeResumableFetch({ baseFetch })
  installedEnv = env
}
