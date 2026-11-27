import { describe, expect, it } from '@effect/vitest'
import { parseTranslationParts, type ChatRequest } from '@simple-ai-translate/protocol'
import { Effect, Stream } from 'effect'
import { makeHybridTransport } from '../src/chat/ChatClient.ts'
import type { PromptApi, PromptSession } from '../src/chat/PromptApi.ts'

const textStream = (chunks: ReadonlyArray<string>): ReadableStream<string> =>
  new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    },
  })

const sseResponse = (lines: ReadonlyArray<string>): Response =>
  new Response(new Blob([...lines]).stream(), {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  })

const sampleRequest = (mode: 'instant' | 'deep' = 'instant'): ChatRequest => ({
  messages: [{ role: 'user', text: 'Two coffees, please', images: [] }],
  nativeLanguage: 'en',
  targetLanguage: 'es',
  mode,
})

describe('Hybrid local-first transport and parser', () => {
  it.effect('streams on-device via Chrome Prompt API first without touching cloud backup', () =>
    Effect.gen(function* () {
      let cloudCalls = 0
      const fakeSession: PromptSession = {
        promptStreaming: () =>
          textStream(['Dos cafés, por favor.\n~~~\ndohs kah-FEHS\n---\nNatural café phrasing.\nlang:es']),
        destroy: () => undefined,
      }
      const fakeApi: PromptApi = {
        availability: async () => 'available',
        create: async () => fakeSession,
      }
      const transport = makeHybridTransport({
        promptApi: () => fakeApi,
        fetch: async () => {
          cloudCalls += 1
          return new Response('should not call cloud', { status: 500 })
        },
      })

      expect(yield* transport.checkLocalAvailability()).toBe('ready')
      const events = yield* Stream.runCollect(transport.stream(sampleRequest('instant')))
      expect(cloudCalls).toBe(0)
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

  it.effect('falls back to Alibaba cloud backup when on-device Prompt API is unavailable', () =>
    Effect.gen(function* () {
      let cloudCalls = 0
      const transport = makeHybridTransport({
        promptApi: () => undefined,
        fetch: async () => {
          cloudCalls += 1
          return sseResponse([
            'data: {"_tag":"Delta","text":"Dos cafés, por favor."}\n\n',
            'data: {"_tag":"Done","model":"qwen3.8-flash","source":"cloud","speakText":"Dos cafés, por favor.","pronunciation":"dohs kah-FEHS","speakLanguage":"es"}\n\n',
          ])
        },
      })

      expect(yield* transport.checkLocalAvailability()).toBe('unavailable')
      const events = yield* Stream.runCollect(transport.stream(sampleRequest('instant')))
      expect(cloudCalls).toBe(1)
      expect(events).toEqual([
        { _tag: 'Delta', text: 'Dos cafés, por favor.' },
        {
          _tag: 'Done',
          model: 'qwen3.8-flash',
          source: 'cloud',
          speakText: 'Dos cafés, por favor.',
          pronunciation: 'dohs kah-FEHS',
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
