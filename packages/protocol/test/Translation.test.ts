import { describe, expect, it } from '@effect/vitest'
import { Effect, Schema } from 'effect'
import {
  ChatRequest,
  ChatStreamEvent,
  LANGUAGES,
  LANGUAGE_LABELS,
  MODEL_FOR_MODE,
  SUPPORTED_LANGUAGES,
  buildTranslatorSystemPrompt,
  localVoicePackOf,
  parseMultiTranslations,
  parseTranslationParts,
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

  it.effect('round-trips stream events and parses translation, pronunciation, note, and language', () =>
    Effect.gen(function* () {
      const codec = Schema.fromJsonString(ChatStreamEvent)
      const encoded = yield* Schema.encodeEffect(codec)({
        _tag: 'Done',
        model: 'gemini-nano',
        source: 'local',
        speakText: 'Kavo z mlekom, prosim.',
        pronunciation: 'KAH-voh z MLEH-kom, PROH-seem',
        speakLanguage: 'sl',
      })
      const decoded = yield* Schema.decodeEffect(codec)(encoded)
      expect(decoded).toEqual({
        _tag: 'Done',
        model: 'gemini-nano',
        source: 'local',
        speakText: 'Kavo z mlekom, prosim.',
        pronunciation: 'KAH-voh z MLEH-kom, PROH-seem',
        speakLanguage: 'sl',
      })

      expect(
        parseTranslationParts(
          'Kavo z mlekom, prosim.\n~~~\nKAH-voh z MLEH-kom\n---\nPolite way to order coffee.\nlang:sl',
          'en',
        ),
      ).toEqual({
        primary: 'Kavo z mlekom, prosim.',
        pronunciation: 'KAH-voh z MLEH-kom',
        note: 'Polite way to order coffee.',
        speakLanguage: 'sl',
      })
      expect(parseTranslationParts('Dober dan.', 'sl')).toEqual({
        primary: 'Dober dan.',
        pronunciation: '',
        note: '',
        speakLanguage: 'sl',
      })
      const multi = parseMultiTranslations(
        '===es\nDos cafés, por favor.\n~~~\ndohs kah-FEHS\n---\nCafé order.\n===ja\nコーヒーを二つください。\n~~~\nkōhī o futatsu kudasai\n---\nPolite counter order.',
        'es',
      )
      expect(multi).toEqual([
        { primary: 'Dos cafés, por favor.', pronunciation: 'dohs kah-FEHS', note: 'Café order.', speakLanguage: 'es' },
        {
          primary: 'コーヒーを二つください。',
          pronunciation: 'kōhī o futatsu kudasai',
          note: 'Polite counter order.',
          speakLanguage: 'ja',
        },
      ])
      expect(
        buildTranslatorSystemPrompt({
          nativeLanguage: 'en',
          targetLanguage: 'es',
          extraTargetLanguages: ['ja'],
        }),
      ).toContain('===<code>')
      for (const code of SUPPORTED_LANGUAGES) {
        expect(LANGUAGES[code].bcp47.length).toBeGreaterThan(2)
        expect(LANGUAGES[code].whisperLanguage.length).toBeGreaterThan(2)
        expect(LANGUAGE_LABELS[code].length).toBeGreaterThan(0)
      }
      expect(LANGUAGES.sl.piperVoice?.id).toBe('sl_SI-artur-medium')
      expect(LANGUAGES.es.piperVoice?.id).toBe('es_ES-davefx-medium')
      expect(LANGUAGES.zh.piperVoice?.id).toBe('zh_CN-huayan-medium')
      expect(localVoicePackOf('en')?.kind).toBe('kokoro')
      expect(localVoicePackOf('sl')?.kind).toBe('piper')
      expect(localVoicePackOf('ja')).toBeUndefined()
    }),
  )
})
