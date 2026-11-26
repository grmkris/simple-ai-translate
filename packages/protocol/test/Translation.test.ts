import { describe, expect, it } from '@effect/vitest'
import { Effect, Schema } from 'effect'
import {
  ChatRequest,
  ChatStreamEvent,
  LANGUAGES,
  LANGUAGE_LABELS,
  MODEL_FOR_MODE,
  SUPPORTED_LANGUAGES,
  splitTranslationParts,
} from '../src/index.ts'

describe('protocol chat and language contracts', () => {
  it.effect('decodes multimodal chat requests and rejects invalid image URLs', () =>
    Effect.gen(function* () {
      const decode = Schema.decodeUnknownEffect(ChatRequest)
      const valid = yield* decode({
        messages: [
          {
            role: 'user',
            text: 'Translate this menu',
            images: [
              {
                id: 'img-1',
                name: 'menu.jpg',
                mimeType: 'image/jpeg',
                dataUrl: 'data:image/jpeg;base64,AAAA',
              },
            ],
          },
        ],
        nativeLanguage: 'en',
        targetLanguage: 'ja',
        mode: 'instant',
      })
      expect(valid.messages).toHaveLength(1)
      expect(MODEL_FOR_MODE[valid.mode]).toBe('qwen3.8-flash')

      const badImage = yield* Effect.flip(
        decode({
          messages: [
            {
              role: 'user',
              text: 'bad',
              images: [
                {
                  id: 'img-2',
                  name: 'evil.svg',
                  mimeType: 'image/jpeg',
                  dataUrl: 'javascript:alert(1)',
                },
              ],
            },
          ],
          nativeLanguage: 'en',
          targetLanguage: 'ja',
          mode: 'deep',
        }),
      )
      expect(Schema.isSchemaError(badImage)).toBe(true)
    }),
  )

  it.effect('round-trips stream events and splits translation from cultural note', () =>
    Effect.gen(function* () {
      const codec = Schema.fromJsonString(ChatStreamEvent)
      const encoded = yield* Schema.encodeEffect(codec)({
        _tag: 'Done',
        model: 'qwen3.8-flash',
        speakText: 'Kavo z mlekom, prosim.',
        speakLanguage: 'sl',
      })
      const decoded = yield* Schema.decodeEffect(codec)(encoded)
      expect(decoded).toEqual({
        _tag: 'Done',
        model: 'qwen3.8-flash',
        speakText: 'Kavo z mlekom, prosim.',
        speakLanguage: 'sl',
      })

      expect(splitTranslationParts('Kavo z mlekom, prosim.\n---\nPolite way to order coffee.')).toEqual({
        primary: 'Kavo z mlekom, prosim.',
        note: 'Polite way to order coffee.',
      })
      expect(splitTranslationParts('Dober dan.')).toEqual({
        primary: 'Dober dan.',
        note: '',
      })
      for (const code of SUPPORTED_LANGUAGES) {
        expect(LANGUAGES[code].bcp47.length).toBeGreaterThan(2)
        expect(LANGUAGE_LABELS[code].length).toBeGreaterThan(0)
      }
    }),
  )
})
