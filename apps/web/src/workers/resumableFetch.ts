const PARTIALS_CACHE_NAME = 'model-partials-v1'
const PARTIAL_URL_PREFIX = 'https://model-partial.local/'
const CHUNK_SIZE = 2 * 1024 * 1024
const MIN_CHUNKED_BYTES = 12 * 1024 * 1024
const PARALLEL_CHUNKS = 3
const MAX_CHUNK_RETRIES = 2

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>

export interface ChunkStore {
  readonly readChunk: (index: number, expectedLength: number) => Promise<Uint8Array | null>
  readonly writeChunk: (index: number, data: Uint8Array) => Promise<void>
  readonly clear: () => Promise<void>
}

const toSafeDirName = (url: string, totalBytes: number): string => {
  try {
    const parsed = new URL(url)
    const slug = parsed.pathname.replace(/[^a-zA-Z0-9._-]+/gu, '_').slice(-110)
    return `${slug}_${String(totalBytes)}`
  } catch {
    return `file_${String(totalBytes)}`
  }
}

const chunkCacheUrl = (dirName: string, index: number): string =>
  `${PARTIAL_URL_PREFIX}${dirName}/part-${String(index).padStart(5, '0')}`

const openCacheChunkStore = async (dirName: string): Promise<ChunkStore | null> => {
  if (typeof caches === 'undefined') return null
  try {
    const cache = await caches.open(PARTIALS_CACHE_NAME)
    const prefix = `${PARTIAL_URL_PREFIX}${dirName}/`
    return {
      readChunk: async (index, expectedLength) => {
        try {
          const hit = await cache.match(chunkCacheUrl(dirName, index))
          if (hit === undefined) return null
          const bytes = new Uint8Array(await hit.arrayBuffer())
          return bytes.byteLength === expectedLength ? bytes : null
        } catch {
          return null
        }
      },
      writeChunk: async (index, data) => {
        try {
          const copy = new Uint8Array(data.byteLength)
          copy.set(data)
          await cache.put(
            chunkCacheUrl(dirName, index),
            new Response(copy, {
              status: 200,
              headers: { 'content-length': String(copy.byteLength) },
            }),
          )
        } catch {
          return
        }
      },
      clear: async () => {
        try {
          const keys = await cache.keys()
          await Promise.all(keys.filter((req) => req.url.startsWith(prefix)).map((req) => cache.delete(req)))
        } catch {
          return
        }
      },
    }
  } catch {
    return null
  }
}

export const getPartialDownloadBytes = async (matchFragment: string): Promise<number> => {
  if (typeof caches === 'undefined') return 0
  try {
    const cache = await caches.open(PARTIALS_CACHE_NAME)
    const keys = await cache.keys()
    let total = 0
    for (const req of keys) {
      if (!req.url.includes(matchFragment)) continue
      const hit = await cache.match(req)
      const len = Number(hit?.headers.get('content-length') ?? 0)
      if (Number.isFinite(len) && len > 0) total += len
    }
    return total
  } catch {
    return 0
  }
}

export const clearPartialDownloads = async (matchFragment: string): Promise<void> => {
  if (typeof caches === 'undefined') return
  try {
    const cache = await caches.open(PARTIALS_CACHE_NAME)
    const keys = await cache.keys()
    await Promise.all(keys.filter((req) => req.url.includes(matchFragment)).map((req) => cache.delete(req)))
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

interface RangeProbeResult {
  readonly totalBytes: number
  readonly contentType: string
  readonly resolvedUrl: string
}

const sendRangeProbe = (
  baseFetch: FetchLike,
  targetUrl: string,
  baseHeaders: Headers,
  signal?: AbortSignal | null,
): Promise<Response> => {
  const headers = new Headers(baseHeaders)
  headers.set('Range', 'bytes=0-0')
  return baseFetch(targetUrl, {
    method: 'GET',
    headers,
    cache: 'no-store',
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  })
}

const extractProbeResult = (res: Response, fallbackUrl: string): RangeProbeResult | null => {
  if (res.status !== 206) return null
  const totalBytes = parseTotalFromContentRange(res.headers.get('content-range'))
  if (totalBytes === null) return null
  const contentType = res.headers.get('content-type') ?? 'application/octet-stream'
  const resolvedUrl = res.url.length > 0 ? res.url : fallbackUrl
  return { totalBytes, contentType, resolvedUrl }
}

const probeRangeSupport = async (
  baseFetch: FetchLike,
  url: string,
  baseHeaders: Headers,
  signal?: AbortSignal | null,
): Promise<RangeProbeResult | null> => {
  const first = await sendRangeProbe(baseFetch, url, baseHeaders, signal)
  const firstResult = extractProbeResult(first, url)
  const redirectedUrl = first.url
  await first.body?.cancel().catch(() => undefined)
  if (firstResult !== null) return firstResult
  if (first.status !== 200 || redirectedUrl.length === 0 || redirectedUrl === url) return null
  const direct = await sendRangeProbe(baseFetch, redirectedUrl, baseHeaders, signal)
  const directResult = extractProbeResult(direct, redirectedUrl)
  await direct.body?.cancel().catch(() => undefined)
  return directResult
}

interface ChunkFetchTarget {
  readonly canonicalUrl: string
  activeUrl: string
}

const fetchSingleChunkAttempt = async (
  baseFetch: FetchLike,
  targetUrl: string,
  baseHeaders: Headers,
  start: number,
  end: number,
  expectedLength: number,
  signal?: AbortSignal | null,
): Promise<{ readonly bytes: Uint8Array; readonly status: number }> => {
  const headers = new Headers(baseHeaders)
  headers.set('Range', `bytes=${String(start)}-${String(end)}`)
  const res = await baseFetch(targetUrl, {
    method: 'GET',
    headers,
    cache: 'no-store',
    credentials: 'omit',
    ...(signal ? { signal } : {}),
  })
  if (res.status !== 206 && res.status !== 200) {
    await res.body?.cancel().catch(() => undefined)
    return { bytes: new Uint8Array(0), status: res.status }
  }
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.byteLength !== expectedLength) {
    throw new Error(`Incomplete chunk: expected ${String(expectedLength)} bytes, got ${String(bytes.byteLength)}`)
  }
  return { bytes, status: res.status }
}

const refreshTargetIfExpired = async (
  status: number,
  baseFetch: FetchLike,
  target: ChunkFetchTarget,
  baseHeaders: Headers,
  signal?: AbortSignal | null,
): Promise<void> => {
  if ((status !== 401 && status !== 403) || target.activeUrl === target.canonicalUrl) return
  const refreshed = await probeRangeSupport(baseFetch, target.canonicalUrl, baseHeaders, signal).catch(() => null)
  target.activeUrl = refreshed?.resolvedUrl ?? target.canonicalUrl
}

const fetchRangeChunk = async (
  baseFetch: FetchLike,
  target: ChunkFetchTarget,
  baseHeaders: Headers,
  start: number,
  end: number,
  signal?: AbortSignal | null,
): Promise<Uint8Array> => {
  const expectedLength = end - start + 1
  let lastError: unknown
  for (let attempt = 0; attempt <= MAX_CHUNK_RETRIES; attempt += 1) {
    try {
      const outcome = await fetchSingleChunkAttempt(
        baseFetch,
        target.activeUrl,
        baseHeaders,
        start,
        end,
        expectedLength,
        signal,
      )
      if (outcome.status === 206 || outcome.status === 200) return outcome.bytes
      await refreshTargetIfExpired(outcome.status, baseFetch, target, baseHeaders, signal)
      throw new Error(`Chunk fetch failed with HTTP ${String(outcome.status)}`)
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
  readonly target: ChunkFetchTarget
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
    options.target,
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
  const openStore = options.openStore ?? openCacheChunkStore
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
      target: { canonicalUrl: url, activeUrl: probe.resolvedUrl },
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
