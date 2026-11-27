import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing'
import { Locator, TestHost } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect, Layer } from 'effect'
import { App } from '../src/App.ts'
import { ChatTransport } from '../src/chat/ChatClient.ts'
import { SpeechSynthesizer, type SpeakRequest } from '../src/tts/TtsService.ts'
import { SpeechInput } from '../src/voice/SpeechInput.ts'

describe('App play', () => {
  it.effect(
    'loads model inventory, downloads a Piper voice, configures Options sheet, transcribes via Whisper, streams, and auto-speaks',
    () =>
      Effect.gen(function* () {
        const spoken: Array<SpeakRequest> = []
        const testLayer = Layer.mergeAll(
          TestHost.layer(),
          ChatTransport.layerTest(
            [
              { _tag: 'Delta', text: 'Dos espressos, por favor.\n~~~\ndohs eh-SPREH-sohs\n---\nNatural café order.' },
              {
                _tag: 'Done',
                model: 'qwen4-max',
                source: 'cloud',
                speakText: 'Dos espressos, por favor.',
                pronunciation: 'dohs eh-SPREH-sohs',
                speakLanguage: 'es',
              },
            ],
            'ready',
          ),
          SpeechSynthesizer.layerTest(spoken, ['en']),
          SpeechInput.layerTest('Two espressos, please', true, 'whisper-webgpu', true),
        )

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {})
          yield* play.expect(Locator.text('On-device AI')).toExist()
          yield* play.expect(Locator.text('Settings · 2')).toExist()
          yield* play.click(HtmlLocator.role('button', { name: 'Settings and offline models' }))
          yield* play.click(HtmlLocator.role('radio', { name: 'Cloud deep', hidden: true }))
          yield* play.click(HtmlLocator.role('switch', { name: 'Auto-speak translations', hidden: true }))
          yield* play.click(HtmlLocator.role('tab', { name: 'Offline models (2)', hidden: true }))
          yield* play.click(HtmlLocator.role('button', { name: 'Download Spanish voice', hidden: true }))
          yield* play.click(HtmlLocator.role('button', { name: 'Done', hidden: true }))
          yield* play.expect(Locator.text('Settings · 3')).toExist()
          yield* play.expect(HtmlLocator.role('button', { name: 'Switch back to Local first' })).toExist()
          yield* play.expect(HtmlLocator.role('button', { name: 'Turn off auto-speak' })).toExist()
          yield* play.click(HtmlLocator.role('button', { name: 'Hold to talk' }))
          yield* play.click(HtmlLocator.role('button', { name: 'Tap to translate' }))
          yield* play.expect(Locator.text('Dos espressos, por favor.')).toExist()
          yield* play.expect(Locator.text('dohs eh-SPREH-sohs')).toExist()
          yield* play.expect(Locator.text('Natural café order.')).toExist()
          yield* play.expect(Locator.text('Piper Local')).toExist()
          assert.deepStrictEqual(spoken, [{ text: 'Dos espressos, por favor.', language: 'es' }])
        }).pipe(Effect.provide(testLayer))
      }),
  )
})
