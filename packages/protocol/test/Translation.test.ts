import { describe, expect, it } from '@effect/vitest'
import { Effect, Schema } from 'effect'
import {
  ChatRequest,
  ChatStreamEvent,
  LANGUAGES,
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  parseMultiTranslations,
} from '../src/index.ts'

describe('protocol translation and language contracts', () => {
  it.effect('decodes translation requests and round-trips stream events and multi-language outputs', () =>
    Effect.gen(function* () {
      const decode = Schema.decodeUnknownEffect(ChatRequest)
      const valid = yield* decode({
        messages: [{ role: 'user', text: 'Two coffees, please.' }],
        nativeLanguage: 'en',
        targetLanguage: 'es',
        extraTargetLanguages: ['ja'],
      })
      expect(valid.messages).toHaveLength(1)
      expect(valid.targetLanguage).toBe('es')

      const codec = Schema.fromJsonString(ChatStreamEvent)
      const encoded = yield* Schema.encodeEffect(codec)({
        _tag: 'Done',
        model: 'opus-mt',
        speakText: 'Kavo z mlekom, prosim.',
        speakLanguage: 'sl',
      })
      expect(yield* Schema.decodeEffect(codec)(encoded)).toEqual({
        _tag: 'Done',
        model: 'opus-mt',
        speakText: 'Kavo z mlekom, prosim.',
        speakLanguage: 'sl',
      })

      expect(parseMultiTranslations('Dober dan.', 'sl')).toEqual([{ text: 'Dober dan.', speakLanguage: 'sl' }])
      expect(parseMultiTranslations('===es\nDos cafés, por favor.\n===ja\nコーヒーを二つください。', 'es')).toEqual([
        { text: 'Dos cafés, por favor.', speakLanguage: 'es' },
        { text: 'コーヒーを二つください。', speakLanguage: 'ja' },
      ])

      for (const code of SUPPORTED_LANGUAGES) {
        expect(LANGUAGES[code].bcp47.length).toBeGreaterThan(2)
        expect(LANGUAGES[code].whisperLanguage.length).toBeGreaterThan(2)
        expect(LANGUAGE_LABELS[code].length).toBeGreaterThan(0)
        if (code !== 'en') expect(LANGUAGES[code].opusCode).toBeDefined()
      }
    }),
  )
})
