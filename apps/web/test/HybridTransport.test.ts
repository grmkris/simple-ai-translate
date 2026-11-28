import { describe, expect, it } from '@effect/vitest'
import { ProviderUnavailable, parseTranslationParts, type ChatRequest } from '@simple-ai-translate/protocol'
import { Effect, Stream } from 'effect'
import type { BrowserTranslatorApi } from '../src/chat/BrowserTranslatorApi.ts'
import { makeLocalTransport } from '../src/chat/ChatClient.ts'
import type { FastTranslateClient } from '../src/chat/FastTranslateClient.ts'
import {
  resolveActiveLocalLlm,
  stripThoughtChunk,
  type LocalLlmId,
  type ThoughtFilterState,
} from '../src/chat/LocalLlmCatalog.ts'
import type { LocalLlmClient } from '../src/chat/LocalLlmClient.ts'
import type { PromptApi, PromptSession } from '../src/chat/PromptApi.ts'
import { createByteProgressTracker, formatDownloadTelemetry } from '../src/workers/webgpu.ts'

const textStream = (chunks: ReadonlyArray<string>): ReadableStream<string> =>
  new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    },
  })

const sampleRequest = (intent: 'translate' | 'draft' | 'auto' = 'auto'): ChatRequest => ({
  messages: [{ role: 'user', text: 'Two coffees, please', images: [] }],
  nativeLanguage: 'en',
  targetLanguage: 'es',
  mode: 'instant',
  intent,
})

const unusedLocalLlm = (): LocalLlmClient => ({
  listCached: async () => [],
  download: async () => undefined,
  remove: async () => undefined,
  stream: () => Stream.fail(new ProviderUnavailable({ reason: 'offline model not called' })),
})

const unusedFastTranslate = (): FastTranslateClient => ({
  checkCached: async () => false,
  download: async () => undefined,
  remove: async () => undefined,
  stream: () => Stream.fail(new ProviderUnavailable({ reason: 'fast translator not downloaded' })),
})

describe('Local-only transport and parser', () => {
  it.effect('fast-paths direct translations through Chrome Translator API before Fast Translate or Prompt API', () =>
    Effect.gen(function* () {
      let promptCalls = 0
      const translatorApi: BrowserTranslatorApi = {
        availability: async () => 'available',
        create: async () => ({
          translate: async () => 'Dos cafés, por favor.',
          destroy: () => undefined,
        }),
      }
      const promptApi: PromptApi = {
        availability: async () => 'available',
        create: async () => {
          promptCalls += 1
          throw new Error('should not call PromptApi')
        },
      }
      const transport = makeLocalTransport({
        translatorApi: () => translatorApi,
        promptApi: () => promptApi,
        fastTranslate: unusedFastTranslate(),
        localLlm: unusedLocalLlm(),
      })

      const events = yield* Stream.runCollect(transport.stream(sampleRequest('translate')))
      expect(promptCalls).toBe(0)
      expect(events).toEqual([
        { _tag: 'Delta', text: 'Dos cafés, por favor.' },
        {
          _tag: 'Done',
          model: 'browser-translator',
          source: 'local',
          speakText: 'Dos cafés, por favor.',
          pronunciation: '',
          speakLanguage: 'es',
        },
      ])
    }),
  )

  it.effect('uses Fast Offline Translator (~106 MB) for direct translation before heavier Qwen3 Smart AI', () =>
    Effect.gen(function* () {
      let fastCalls = 0
      const fastTranslate: FastTranslateClient = {
        checkCached: async () => true,
        download: async () => undefined,
        remove: async () => undefined,
        stream: () => {
          fastCalls += 1
          return Stream.fromIterable([
            { _tag: 'Delta' as const, text: 'Dos cafés, por favor.' },
            {
              _tag: 'Done' as const,
              model: 'opus-mt-fast',
              source: 'local' as const,
              speakText: 'Dos cafés, por favor.',
              pronunciation: '',
              speakLanguage: 'es' as const,
            },
          ])
        },
      }
      const transport = makeLocalTransport({
        translatorApi: () => undefined,
        promptApi: () => undefined,
        fastTranslate,
        localLlm: unusedLocalLlm(),
      })

      expect(yield* transport.checkFastTranslateCached()).toBe(true)
      const events = yield* Stream.runCollect(transport.stream(sampleRequest('translate')))
      expect(fastCalls).toBe(1)
      expect(events).toEqual([
        { _tag: 'Delta', text: 'Dos cafés, por favor.' },
        {
          _tag: 'Done',
          model: 'opus-mt-fast',
          source: 'local',
          speakText: 'Dos cafés, por favor.',
          pronunciation: '',
          speakLanguage: 'es',
        },
      ])
    }),
  )

  it.effect('streams on-device via Chrome Prompt API when Translator API is unavailable', () =>
    Effect.gen(function* () {
      const fakeSession: PromptSession = {
        promptStreaming: () =>
          textStream(['Dos cafés, por favor.\n~~~\ndohs kah-FEHS\n---\nNatural café phrasing.\nlang:es']),
        destroy: () => undefined,
      }
      const fakeApi: PromptApi = {
        availability: async () => 'available',
        create: async () => fakeSession,
      }
      const transport = makeLocalTransport({
        translatorApi: () => undefined,
        promptApi: () => fakeApi,
        fastTranslate: unusedFastTranslate(),
        localLlm: unusedLocalLlm(),
      })

      expect(yield* transport.checkLocalAvailability()).toBe('ready')
      const events = yield* Stream.runCollect(transport.stream(sampleRequest('draft')))
      expect(events).toEqual([
        { _tag: 'Delta', text: 'Dos cafés, por favor.\n~~~\ndohs kah-FEHS\n---\nNatural café phrasing.\nlang:es' },
        {
          _tag: 'Done',
          model: 'gemini-nano',
          source: 'local',
          speakText: 'Dos cafés, por favor.',
          pronunciation: 'dohs kah-FEHS',
          speakLanguage: 'es',
        },
      ])
    }),
  )

  it.effect('routes preferred Gemma / Qwen local LLM when Chrome built-in APIs are unavailable', () =>
    Effect.gen(function* () {
      let localLlmCalls = 0
      let receivedModel: LocalLlmId | undefined
      const localLlm: LocalLlmClient = {
        listCached: async () => ['gemma-3-270m', 'gemma-3-1b'],
        download: async () => undefined,
        remove: async () => undefined,
        stream: (_request, preferred) => {
          localLlmCalls += 1
          receivedModel = preferred
          return Stream.fromIterable([
            { _tag: 'Delta' as const, text: 'Dos cafés, por favor.' },
            {
              _tag: 'Done' as const,
              model: 'gemma-3-1b-onnx',
              source: 'local' as const,
              speakText: 'Dos cafés, por favor.',
              pronunciation: '',
              speakLanguage: 'es' as const,
            },
          ])
        },
      }
      const transport = makeLocalTransport({
        translatorApi: () => undefined,
        promptApi: () => undefined,
        fastTranslate: unusedFastTranslate(),
        localLlm,
      })

      expect(yield* transport.checkLocalAvailability()).toBe('unavailable')
      expect(yield* transport.listCachedLocalLlms()).toEqual(['gemma-3-270m', 'gemma-3-1b'])
      const events = yield* Stream.runCollect(transport.stream(sampleRequest('auto'), 'gemma-3-1b'))
      expect(localLlmCalls).toBe(1)
      expect(receivedModel).toBe('gemma-3-1b')
      expect(events).toEqual([
        { _tag: 'Delta', text: 'Dos cafés, por favor.' },
        {
          _tag: 'Done',
          model: 'gemma-3-1b-onnx',
          source: 'local',
          speakText: 'Dos cafés, por favor.',
          pronunciation: '',
          speakLanguage: 'es',
        },
      ])
    }),
  )

  it.effect('resolves active local LLM fallback and strips Qwen3 and Gemma 4 thought tags cleanly', () =>
    Effect.sync(() => {
      expect(resolveActiveLocalLlm('gemma-3-1b', ['gemma-3-270m', 'gemma-3-1b'])).toBe('gemma-3-1b')
      expect(resolveActiveLocalLlm('gemma-4-e2b', ['gemma-3-270m'])).toBe('gemma-3-270m')
      expect(resolveActiveLocalLlm('qwen3-0.6b', [])).toBeUndefined()

      const qwenState: ThoughtFilterState = { closeTag: null }
      const qwenOut =
        stripThoughtChunk('<think>internal ', qwenState) + stripThoughtChunk('plan</think>Dober dan.', qwenState)
      expect(qwenOut).toBe('Dober dan.')

      const gemmaState: ThoughtFilterState = { closeTag: null }
      const gemmaOut =
        stripThoughtChunk('<|channel>thought\nreasoning', gemmaState) +
        stripThoughtChunk('\n<channel|>Buenos días.', gemmaState)
      expect(gemmaOut).toBe('Buenos días.')
    }),
  )

  it.effect('parses primary phrase, phonetic transcript, cultural note, and detected language code', () =>
    Effect.sync(() => {
      const parsed = parseTranslationParts(
        'Two espressos, please.\n~~~\ntoo eh-SPREH-sohz\n---\nPolite café order.\nlang:en',
        'ja',
      )
      expect(parsed).toEqual({
        primary: 'Two espressos, please.',
        pronunciation: 'too eh-SPREH-sohz',
        note: 'Polite café order.',
        speakLanguage: 'en',
      })
    }),
  )

  it.effect('tracks real multi-file byte progress monotonically with MB/s and ETA telemetry', () =>
    Effect.sync(() => {
      let now = 1_000
      const track = createByteProgressTracker(330_000_000, () => now)
      const first = track({ status: 'progress', file: 'tokenizer.json', loaded: 3_300_000, total: 3_300_000 })
      expect(first?.percent).toBe(1)
      expect(first?.phase).toBe('downloading')
      expect(track({ status: 'progress_total', loaded: 3_300_000, total: 3_300_000, progress: 100 })).toBeNull()
      expect(track({ status: 'progress', file: 'onnx/model_q4.onnx', loaded: 200_000, total: 200_000 })).toBeNull()
      now = 2_000
      const mid = track({
        status: 'progress',
        file: 'onnx/model_q4.onnx_data',
        loaded: 165_000_000,
        total: 323_000_000,
      })
      expect(mid?.percent).toBe(51)
      expect(mid?.bytesPerSec).toBeGreaterThan(100_000_000)
      if (mid !== null) expect(formatDownloadTelemetry(mid)).toContain('MB/s')
      now = 3_000
      const end = track({
        status: 'progress',
        file: 'onnx/model_q4.onnx_data',
        loaded: 323_000_000,
        total: 323_000_000,
      })
      expect(end?.percent).toBe(99)
      expect(end?.phase).toBe('preparing')
      if (end !== null) expect(formatDownloadTelemetry(end)).toBe('Preparing model on device…')
      expect(
        formatDownloadTelemetry({
          percent: 12,
          loadedBytes: 34_000_000,
          totalBytes: 280_000_000,
          bytesPerSec: 420_000,
          phase: 'downloading',
        }),
      ).toContain('420 KB/s')
    }),
  )
})
