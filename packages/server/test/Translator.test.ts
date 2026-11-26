import { describe, expect, it } from '@effect/vitest'
import { IdenticalLanguages } from '@simple-ai-translate/protocol'
import { Effect } from 'effect'
import { checkHealth, Translator } from '../src/index.ts'

describe('Translator service', () => {
  it.effect('translates valid requests through Translator.layerEcho', () =>
    Effect.gen(function* () {
      const translator = yield* Translator
      const result = yield* translator.translate({
        sourceText: 'Good morning',
        sourceLanguage: 'en',
        targetLanguage: 'sl',
      })
      expect(result).toEqual({
        translatedText: '[Slovenian] Good morning',
        sourceLanguage: 'en',
        targetLanguage: 'sl',
        characterCount: 12,
      })
    }).pipe(Effect.provide(Translator.layerEcho)),
  )

  it.effect('fails with IdenticalLanguages when source and target match', () =>
    Effect.gen(function* () {
      const translator = yield* Translator
      const error = yield* Effect.flip(
        translator.translate({
          sourceText: 'Hello',
          sourceLanguage: 'en',
          targetLanguage: 'en',
        }),
      )
      expect(error).toBeInstanceOf(IdenticalLanguages)
    }).pipe(Effect.provide(Translator.layerEcho)),
  )

  it.effect('reports healthy status', () =>
    Effect.gen(function* () {
      const status = yield* checkHealth
      expect(status).toEqual({ ok: true, service: 'simple-ai-translate' })
    }),
  )
})
