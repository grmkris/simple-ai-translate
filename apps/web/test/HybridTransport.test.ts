import { describe, expect, it } from '@effect/vitest'
import { parseMultiTranslations, type ChatRequest } from '@simple-ai-translate/protocol'
import { Effect, Stream } from 'effect'
import { makeOfflineTransport } from '../src/chat/ChatClient.ts'
import type { FastTranslateClient } from '../src/chat/FastTranslateClient.ts'
import { createByteProgressTracker, formatDownloadTelemetry } from '../src/workers/webgpu.ts'

const sampleRequest = (): ChatRequest => ({
  messages: [{ role: 'user', text: 'Two coffees, please' }],
  nativeLanguage: 'en',
  targetLanguage: 'es',
})

describe('Offline Opus-MT transport and progress telemetry', () => {
  it.effect('routes translation directly through Opus-MT offline client and emits progress telemetry', () =>
    Effect.gen(function* () {
      let cached = false
      let calls = 0
      const translator: FastTranslateClient = {
        checkCached: async () => cached,
        download: async () => {
          cached = true
        },
        remove: async () => {
          cached = false
        },
        stream: () => {
          calls += 1
          return Stream.fromIterable([
            { _tag: 'Delta' as const, text: 'Dos cafés, por favor.' },
            {
              _tag: 'Done' as const,
              model: 'opus-mt',
              speakText: 'Dos cafés, por favor.',
              speakLanguage: 'es' as const,
            },
          ])
        },
      }
      const transport = makeOfflineTransport(translator)

      expect(yield* transport.checkTranslatorCached()).toBe(false)
      yield* transport.downloadTranslator()
      expect(yield* transport.checkTranslatorCached()).toBe(true)

      const events = yield* Stream.runCollect(transport.stream(sampleRequest()))
      expect(calls).toBe(1)
      expect(events).toEqual([
        { _tag: 'Delta', text: 'Dos cafés, por favor.' },
        {
          _tag: 'Done',
          model: 'opus-mt',
          speakText: 'Dos cafés, por favor.',
          speakLanguage: 'es',
        },
      ])

      yield* transport.removeTranslator()
      expect(yield* transport.checkTranslatorCached()).toBe(false)
    }),
  )

  it.effect('parses multi-language Opus-MT sections cleanly', () =>
    Effect.sync(() => {
      const sections = parseMultiTranslations('===es\nDos cafés, por favor.\n===sl\nDve kavi, prosim.', 'es')
      expect(sections).toEqual([
        { text: 'Dos cafés, por favor.', speakLanguage: 'es' },
        { text: 'Dve kavi, prosim.', speakLanguage: 'sl' },
      ])
    }),
  )

  it.effect('tracks real multi-file byte progress monotonically with MB/s, KB/s, ETA, and preparing phase', () =>
    Effect.sync(() => {
      let now = 1_000
      const track = createByteProgressTracker(225_000_000, () => now)
      const first = track({ status: 'progress', file: 'en-mul/tokenizer.json', loaded: 2_250_000, total: 2_250_000 })
      expect(first?.percent).toBe(1)
      expect(first?.phase).toBe('downloading')
      expect(track({ status: 'progress_total', loaded: 2_250_000, total: 2_250_000, progress: 100 })).toBeNull()
      now = 2_000
      const mid = track({
        status: 'progress',
        file: 'en-mul/onnx/encoder_model_quantized.onnx',
        loaded: 112_000_000,
        total: 112_000_000,
      })
      expect(mid?.percent).toBe(51)
      expect(mid?.bytesPerSec).toBeGreaterThan(50_000_000)
      if (mid !== null) expect(formatDownloadTelemetry(mid)).toContain('MB/s')
      now = 3_000
      const end = track({
        status: 'progress',
        file: 'mul-en/onnx/decoder_model_merged_quantized.onnx',
        loaded: 112_000_000,
        total: 112_000_000,
      })
      expect(end?.percent).toBe(99)
      expect(end?.phase).toBe('preparing')
      if (end !== null) expect(formatDownloadTelemetry(end)).toBe('Preparing model on device…')
      expect(
        formatDownloadTelemetry({
          percent: 12,
          loadedBytes: 27_000_000,
          totalBytes: 225_000_000,
          bytesPerSec: 420_000,
          phase: 'downloading',
        }),
      ).toContain('420 KB/s')
    }),
  )
})
