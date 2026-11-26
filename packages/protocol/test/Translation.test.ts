import { describe, expect, it } from '@effect/vitest'
import { Effect, Schema } from 'effect'
import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES, TranslationRequest, TranslationResult } from '../src/index.ts'

describe('protocol schemas', () => {
  it.effect('decodes valid translation requests and rejects blank input', () =>
    Effect.gen(function* () {
      const decode = Schema.decodeUnknownEffect(TranslationRequest)
      const valid = yield* decode({
        sourceText: 'Hello world',
        sourceLanguage: 'en',
        targetLanguage: 'sl',
      })
      expect(valid).toEqual({
        sourceText: 'Hello world',
        sourceLanguage: 'en',
        targetLanguage: 'sl',
      })
      const invalid = yield* Effect.flip(
        decode({
          sourceText: '   ',
          sourceLanguage: 'en',
          targetLanguage: 'sl',
        }),
      )
      expect(Schema.isSchemaError(invalid)).toBe(true)
    }),
  )

  it.effect('round-trips translation results and maps every language label', () =>
    Effect.gen(function* () {
      const codec = Schema.fromJsonString(TranslationResult)
      const encoded = yield* Schema.encodeEffect(codec)({
        translatedText: 'Pozdravljen svet',
        sourceLanguage: 'en',
        targetLanguage: 'sl',
        characterCount: 11,
      })
      const decoded = yield* Schema.decodeEffect(codec)(encoded)
      expect(decoded.translatedText).toBe('Pozdravljen svet')
      for (const code of SUPPORTED_LANGUAGES) {
        expect(LANGUAGE_LABELS[code].length).toBeGreaterThan(0)
      }
    }),
  )
})
