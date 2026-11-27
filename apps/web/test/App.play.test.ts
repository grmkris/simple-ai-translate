import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing'
import { Locator, TestHost } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect, Layer } from 'effect'
import { App } from '../src/App.ts'
import { ChatTransport } from '../src/chat/ChatClient.ts'
import { HistoryStore } from '../src/storage/HistoryStore.ts'
import { SpeechSynthesizer, type SpeakRequest } from '../src/tts/TtsService.ts'
import { SpeechInput } from '../src/voice/SpeechInput.ts'

describe('App play', () => {
  it.effect(
    'loads model inventory, configures Settings, transcribes via Whisper, auto-speaks, and persists history across reloads',
    () =>
      Effect.gen(function* () {
        const spoken: Array<SpeakRequest> = []
        const historyLayer = HistoryStore.layerTest()
        const testLayer = Layer.mergeAll(
          TestHost.layer(),
          historyLayer,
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
          yield* play.click(HtmlLocator.role('button', { name: 'Settings and offline models' }))
          yield* play.click(HtmlLocator.role('radio', { name: 'Cloud deep', hidden: true }))
          yield* play.click(HtmlLocator.role('switch', { name: 'Auto-speak translations', hidden: true }))
          yield* play.click(HtmlLocator.role('tab', { name: 'Offline models (2)', hidden: true }))
          yield* play.click(HtmlLocator.role('button', { name: 'Download Spanish voice', hidden: true }))
          yield* play.expect(HtmlLocator.role('tab', { name: 'Offline models (3)', hidden: true })).toExist()
          yield* play.click(HtmlLocator.role('button', { name: 'Done', hidden: true }))
          yield* play.expect(HtmlLocator.role('button', { name: 'Switch back to Local first' })).toExist()
          yield* play.expect(HtmlLocator.role('button', { name: 'Turn off auto-speak' })).toExist()
          yield* play.click(HtmlLocator.role('button', { name: 'Hold to talk' }))
          yield* play.click(HtmlLocator.role('button', { name: 'Tap to translate' }))
          yield* play.expect(Locator.text('Dos espressos, por favor.')).toExist()
          yield* play.expect(Locator.text('dohs eh-SPREH-sohs')).toExist()
          yield* play.expect(Locator.text('Natural café order.')).toExist()
          assert.deepStrictEqual(spoken, [{ text: 'Dos espressos, por favor.', language: 'es' }])
        }).pipe(Effect.provide(testLayer))

        yield* Effect.gen(function* () {
          const reloaded = yield* HtmlPlay.make(App, {})
          yield* reloaded.expect(Locator.text('Two espressos, please')).toExist()
          yield* reloaded.expect(Locator.text('Dos espressos, por favor.')).toExist()
          yield* reloaded.expect(HtmlLocator.role('button', { name: 'Switch back to Local first' })).toExist()
          yield* reloaded.expect(HtmlLocator.role('button', { name: 'Turn off auto-speak' })).toExist()
        }).pipe(Effect.provide(testLayer))
      }),
  )
})
