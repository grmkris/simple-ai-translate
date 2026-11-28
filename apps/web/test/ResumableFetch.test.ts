import { describe, expect, it } from '@effect/vitest'
import { Effect } from 'effect'
import { makeResumableFetch, type ChunkStore, type FetchLike } from '../src/workers/resumableFetch.ts'
import { clearModelReady, isModelMarkedReady, markModelReady, modelReadyKey } from '../src/workers/webgpu.ts'

const cacheKey = (req: RequestInfo | URL): string =>
  typeof req === 'string' ? req : req instanceof URL ? req.href : req.url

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
    const match = /^bytes=(\d+)-(\d+)$/u.exec(range)
    if (match === null) return new Response(null, { status: 416 })
    const start = Number(match[1])
    const end = Math.min(payload.byteLength - 1, Number(match[2]))
    const slice = payload.slice(start, end + 1)
    return new Response(slice, {
      status: 206,
      headers: {
        'content-type': 'application/octet-stream',
        'content-length': String(slice.byteLength),
        'content-range': `bytes ${String(start)}-${String(end)}/${String(payload.byteLength)}`,
      },
    })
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
})
