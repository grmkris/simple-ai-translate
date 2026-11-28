import { describe, expect, it } from '@effect/vitest'
import { Effect } from 'effect'
import {
  clearPartialDownloads,
  getPartialDownloadBytes,
  makeResumableFetch,
  type ChunkStore,
  type FetchLike,
} from '../src/workers/resumableFetch.ts'
import { clearModelReady, isModelMarkedReady, markModelReady, modelReadyKey } from '../src/workers/webgpu.ts'

const cacheKey = (req: RequestInfo | URL): string =>
  typeof req === 'string' ? req : req instanceof URL ? req.href : req.url

const makeFakeBrowserCaches = () => {
  const cacheMap = new Map<string, Uint8Array>()
  const fakeCache = {
    keys: async () => [...cacheMap.keys()].map((url) => new Request(url)),
    match: async (req: RequestInfo | URL) => {
      const hit = cacheMap.get(cacheKey(req))
      return hit !== undefined
        ? new Response(new Uint8Array(hit), { status: 200, headers: { 'content-length': String(hit.byteLength) } })
        : undefined
    },
    put: async (req: RequestInfo | URL, res: Response) => {
      cacheMap.set(cacheKey(req), new Uint8Array(await res.arrayBuffer()))
    },
    delete: async (req: RequestInfo | URL) => cacheMap.delete(cacheKey(req)),
  }
  return { fakeCache }
}

const makeRangeSliceResponse = (payload: Uint8Array, range: string, url?: string): Response => {
  const match = /^bytes=(\d+)-(\d+)$/u.exec(range)
  if (match === null) return new Response(null, { status: 416 })
  const start = Number(match[1])
  const end = Math.min(payload.byteLength - 1, Number(match[2]))
  const slice = payload.slice(start, end + 1)
  const res = new Response(slice, {
    status: 206,
    headers: {
      'content-type': 'application/octet-stream',
      'content-length': String(slice.byteLength),
      'content-range': `bytes ${String(start)}-${String(end)}/${String(payload.byteLength)}`,
    },
  })
  if (url !== undefined) Object.defineProperty(res, 'url', { value: url })
  return res
}

const makeSafariRedirectFetch = (
  canonicalUrl: string,
  payload: Uint8Array,
  getSignedUrl: () => string,
  requested: string[],
  shouldFailRange: (range: string) => boolean,
): FetchLike => {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString()
    const range = new Headers(init?.headers).get('range') ?? 'none'
    requested.push(`${url}|${range}|${init?.credentials ?? 'default'}`)
    if (url === canonicalUrl) {
      const res = new Response(new Uint8Array(payload), {
        status: 200,
        headers: { 'content-length': String(payload.byteLength), 'content-type': 'application/octet-stream' },
      })
      Object.defineProperty(res, 'url', { value: getSignedUrl() })
      return res
    }
    if (shouldFailRange(range)) throw new Error('Simulated refresh interruption')
    return makeRangeSliceResponse(payload, range, url)
  }
}

const makeMemoryStore = () => {
  const chunks = new Map<number, Uint8Array>()
  let cleared = false
  const store: ChunkStore = {
    readChunk: async (index, expectedLength) => {
      const hit = chunks.get(index)
      return hit !== undefined && hit.byteLength === expectedLength ? hit : null
    },
    writeChunk: async (index, data) => {
      chunks.set(index, new Uint8Array(data))
    },
    clear: async () => {
      cleared = true
      chunks.clear()
    },
  }
  return { store, chunks, wasCleared: () => cleared }
}

const makeRangeServer = (payload: Uint8Array, options?: { readonly failRangeOnce?: string }) => {
  const requestedRanges: string[] = []
  let failedOnce = false
  const fetchFn: FetchLike = async (_input, init) => {
    const range = new Headers(init?.headers).get('range')
    if (range === null) {
      return new Response(new Uint8Array(payload), {
        status: 200,
        headers: { 'content-length': String(payload.byteLength), 'content-type': 'application/octet-stream' },
      })
    }
    requestedRanges.push(range)
    if (options?.failRangeOnce === range && !failedOnce) {
      failedOnce = true
      throw new Error('Simulated mobile network drop')
    }
    return makeRangeSliceResponse(payload, range)
  }
  return { fetchFn, requestedRanges }
}

describe('OPFS resumable parallel Range fetcher', () => {
  it.effect('downloads chunks in parallel, reassembles exact bytes, retries transient drops, and clears partials', () =>
    Effect.promise(async () => {
      const payload = new Uint8Array(10_000)
      for (let i = 0; i < payload.length; i += 1) payload[i] = i % 251
      const mem = makeMemoryStore()
      const server = makeRangeServer(payload, { failRangeOnce: 'bytes=3000-5999' })
      const resumable = makeResumableFetch({
        baseFetch: server.fetchFn,
        openStore: async () => mem.store,
        chunkSize: 3_000,
        minChunkedBytes: 5_000,
        concurrency: 3,
      })

      const res = await resumable(
        'https://huggingface.co/onnx-community/gemma-3-270m-it-ONNX/resolve/main/onnx/model_q4.onnx_data',
      )
      expect(res.status).toBe(200)
      expect(res.headers.get('content-length')).toBe('10000')
      const received = new Uint8Array(await res.arrayBuffer())
      expect(received).toEqual(payload)
      expect(mem.wasCleared()).toBe(true)
      expect(server.requestedRanges).toContain('bytes=0-0')
      expect(server.requestedRanges).toContain('bytes=0-2999')
      expect(server.requestedRanges).toContain('bytes=9000-9999')
    }),
  )

  it.effect('resumes across refresh by reading saved chunks from store without re-downloading them', () =>
    Effect.promise(async () => {
      const payload = new Uint8Array(12_000)
      for (let i = 0; i < payload.length; i += 1) payload[i] = (i * 7) % 256
      const mem = makeMemoryStore()
      await mem.store.writeChunk(0, payload.slice(0, 3_000))
      await mem.store.writeChunk(1, payload.slice(3_000, 6_000))

      const server = makeRangeServer(payload)
      const resumable = makeResumableFetch({
        baseFetch: server.fetchFn,
        openStore: async () => mem.store,
        chunkSize: 3_000,
        minChunkedBytes: 5_000,
        concurrency: 2,
      })

      const res = await resumable(
        'https://huggingface.co/onnx-community/gemma-3-270m-it-ONNX/resolve/main/onnx/model_q4.onnx_data',
      )
      const received = new Uint8Array(await res.arrayBuffer())
      expect(received).toEqual(payload)
      expect(server.requestedRanges).not.toContain('bytes=0-2999')
      expect(server.requestedRanges).not.toContain('bytes=3000-5999')
      expect(server.requestedRanges).toContain('bytes=6000-8999')
      expect(server.requestedRanges).toContain('bytes=9000-11999')
    }),
  )

  it.effect('passes through non-model JSON files and explicit Range probes untouched', () =>
    Effect.promise(async () => {
      const calls: string[] = []
      const baseFetch: FetchLike = async (input, init) => {
        const url = typeof input === 'string' ? input : input.toString()
        const range = new Headers(init?.headers).get('range') ?? 'none'
        calls.push(`${url}|${range}`)
        return new Response('ok', { status: range === 'none' ? 200 : 206 })
      }
      const resumable = makeResumableFetch({ baseFetch })
      await resumable('https://huggingface.co/onnx-community/gemma-3-270m-it-ONNX/resolve/main/tokenizer.json')
      await resumable(
        'https://huggingface.co/onnx-community/gemma-3-270m-it-ONNX/resolve/main/onnx/model_q4.onnx_data',
        {
          headers: { Range: 'bytes=0-0' },
        },
      )
      expect(calls).toEqual([
        'https://huggingface.co/onnx-community/gemma-3-270m-it-ONNX/resolve/main/tokenizer.json|none',
        'https://huggingface.co/onnx-community/gemma-3-270m-it-ONNX/resolve/main/onnx/model_q4.onnx_data|bytes=0-0',
      ])
    }),
  )

  it.effect('treats a partial .onnx graph cache as not ready until the explicit completion marker is written', () =>
    Effect.promise(async () => {
      const entries = new Map<string, Response>()
      entries.set(
        'https://huggingface.co/onnx-community/gemma-3-270m-it-ONNX/resolve/main/onnx/model_q4.onnx',
        new Response(new Uint8Array([1, 2, 3])),
      )
      const fakeCache = {
        match: async (req: RequestInfo | URL) => entries.get(cacheKey(req)),
        put: async (req: RequestInfo | URL, res: Response) => {
          entries.set(cacheKey(req), res)
        },
        delete: async (req: RequestInfo | URL) => entries.delete(cacheKey(req)),
      }
      const prevCaches = globalThis.caches
      Object.defineProperty(globalThis, 'caches', {
        configurable: true,
        value: { open: async () => fakeCache },
      })
      try {
        const key = modelReadyKey('llm', 'gemma-3-270m')
        expect(await isModelMarkedReady('transformers-cache', key)).toBe(false)
        await markModelReady('transformers-cache', key)
        expect(await isModelMarkedReady('transformers-cache', key)).toBe(true)
        await clearModelReady('transformers-cache', key)
        expect(await isModelMarkedReady('transformers-cache', key)).toBe(false)
      } finally {
        Object.defineProperty(globalThis, 'caches', { configurable: true, value: prevCaches })
      }
    }),
  )

  it.effect(
    'recovers when Safari drops Range across HF 302 redirect and resumes from Cache Storage across rotating CDN URLs',
    () =>
      Effect.promise(async () => {
        const payload = new Uint8Array(12_000)
        for (let i = 0; i < payload.length; i += 1) payload[i] = (i * 13) % 256
        const { fakeCache } = makeFakeBrowserCaches()
        const prevCaches = globalThis.caches
        Object.defineProperty(globalThis, 'caches', {
          configurable: true,
          value: { open: async () => fakeCache },
        })
        try {
          const canonicalUrl =
            'https://huggingface.co/onnx-community/gemma-3-270m-it-ONNX/resolve/main/onnx/model_q4.onnx_data'
          let activeSignedUrl = 'https://us.aws.cdn.hf.co/xet-bridge-us/signed-token-1'
          let interruptAfterChunk1 = true
          const requested: string[] = []
          const resumable = makeResumableFetch({
            baseFetch: makeSafariRedirectFetch(
              canonicalUrl,
              payload,
              () => activeSignedUrl,
              requested,
              (range) => interruptAfterChunk1 && (range === 'bytes=6000-8999' || range === 'bytes=9000-11999'),
            ),
            chunkSize: 3_000,
            minChunkedBytes: 5_000,
            concurrency: 2,
          })

          const firstRes = await resumable(canonicalUrl)
          const reader = firstRes.body?.getReader()
          expect(reader).toBeDefined()
          if (reader !== undefined) {
            await reader.read()
            await reader.read()
            await reader.cancel()
          }
          expect(await getPartialDownloadBytes('gemma-3-270m-it-ONNX')).toBe(6_000)

          interruptAfterChunk1 = false
          activeSignedUrl = 'https://us.aws.cdn.hf.co/xet-bridge-us/signed-token-2'
          requested.length = 0
          const secondRes = await resumable(canonicalUrl)
          const received = new Uint8Array(await secondRes.arrayBuffer())
          expect(received).toEqual(payload)
          expect(requested).toContain(`${activeSignedUrl}|bytes=0-0|omit`)
          expect(requested).not.toContain(`${activeSignedUrl}|bytes=0-2999|omit`)
          expect(requested).not.toContain(`${activeSignedUrl}|bytes=3000-5999|omit`)
          expect(requested).toContain(`${activeSignedUrl}|bytes=6000-8999|omit`)
          expect(requested).toContain(`${activeSignedUrl}|bytes=9000-11999|omit`)
          expect(await getPartialDownloadBytes('gemma-3-270m-it-ONNX')).toBe(0)
          await clearPartialDownloads('gemma-3-270m-it-ONNX')
        } finally {
          Object.defineProperty(globalThis, 'caches', { configurable: true, value: prevCaches })
        }
      }),
  )
})
