import { describe, expect, it } from '@effect/vitest'
import { ProviderUnavailable, parseTranslationParts, type ChatRequest } from '@simple-ai-translate/protocol'
import { Effect, Stream } from 'effect'
import type { BrowserTranslatorApi } from '../src/chat/BrowserTranslatorApi.ts'
import { makeLocalTransport } from '../src/chat/ChatClient.ts'
import type { FastTranslateClient } from '../src/chat/FastTranslateClient.ts'
import type { LocalLlmClient } from '../src/chat/LocalLlmClient.ts'
import type { PromptApi, PromptSession } from '../src/chat/PromptApi.ts'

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
  checkCached: async () => false,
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

  it.effect('falls back to Qwen3 local worker when Chrome built-in APIs are unavailable', () =>
    Effect.gen(function* () {
      let localLlmCalls = 0
      const localLlm: LocalLlmClient = {
        checkCached: async () => true,
        download: async () => undefined,
        remove: async () => undefined,
        stream: () => {
          localLlmCalls += 1
          return Stream.fromIterable([
            { _tag: 'Delta' as const, text: 'Dos cafés, por favor.' },
            {
              _tag: 'Done' as const,
              model: 'qwen3-0.6b-onnx',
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
      expect(yield* transport.checkOfflineLlmCached()).toBe(true)
      const events = yield* Stream.runCollect(transport.stream(sampleRequest('auto')))
      expect(localLlmCalls).toBe(1)
      expect(events).toEqual([
        { _tag: 'Delta', text: 'Dos cafés, por favor.' },
        {
          _tag: 'Done',
          model: 'qwen3-0.6b-onnx',
          source: 'local',
          speakText: 'Dos cafés, por favor.',
          pronunciation: '',
          speakLanguage: 'es',
        },
      ])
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
})
