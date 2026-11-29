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
    'downloads offline translator & voice pack, speaks via Whisper multi-mic, auto-speaks, and persists across reloads',
    () =>
      Effect.gen(function* () {
        const spoken: Array<SpeakRequest> = []
        const historyLayer = HistoryStore.layerTest({
          nativeLanguage: 'en',
          targetLanguage: 'es',
          extraTargetLanguages: [],
          mode: 'instant',
          autoSpeak: false,
          voiceAutoSend: true,
          onboardingDismissed: true,
          messages: [],
          sequence: 0,
        })
        const testLayer = Layer.mergeAll(
          TestHost.layer(),
          historyLayer,
          ChatTransport.layerTest(
            [
              { _tag: 'Delta', text: 'Dos espressos, por favor.\n~~~\ndohs eh-SPREH-sohs\n---\nNatural café order.' },
              {
                _tag: 'Done',
                model: 'qwen3-0.6b-onnx',
                source: 'local',
                speakText: 'Dos espressos, por favor.',
                pronunciation: 'dohs eh-SPREH-sohs',
                speakLanguage: 'es',
              },
            ],
            'unavailable',
            [],
          ),
          SpeechSynthesizer.layerTest(spoken, ['en']),
          SpeechInput.layerTest('Two espressos, please', true, 'whisper-webgpu', true),
        )

        yield* Effect.gen(function* () {
          const play = yield* HtmlPlay.make(App, {})
          yield* play.click(HtmlLocator.role('button', { name: 'Settings and offline models' }))
          yield* play.click(HtmlLocator.role('switch', { name: 'Auto-speak translations', hidden: true }))
          yield* play.click(HtmlLocator.role('tab', { name: 'Models (2)', hidden: true }))
          yield* play.click(HtmlLocator.role('button', { name: 'Download fast offline translator', hidden: true }))
          yield* play.expect(HtmlLocator.role('tab', { name: 'Models (3)', hidden: true })).toExist()
          yield* play.click(HtmlLocator.role('button', { name: 'Download Gemma 3 270M', hidden: true }))
          yield* play.expect(HtmlLocator.role('tab', { name: 'Models (4)', hidden: true })).toExist()
          yield* play.click(HtmlLocator.role('button', { name: 'Download Spanish voice', hidden: true }))
          yield* play.expect(HtmlLocator.role('tab', { name: 'Models (5)', hidden: true })).toExist()
          yield* play.keydown('document', 'Escape')
          yield* play.expect(HtmlLocator.role('button', { name: 'Turn off auto-speak' })).toExist()
          yield* play.click(HtmlLocator.role('button', { name: 'Tap or hold to speak English' }))
          yield* play.click(HtmlLocator.role('button', { name: 'Tap to stop' }))
          yield* play.expect(Locator.text('Dos espressos, por favor.')).toExist()
          yield* play.expect(Locator.text('dohs eh-SPREH-sohs')).toExist()
          yield* play.expect(Locator.text('Natural café order.')).toExist()
          assert.deepStrictEqual(spoken, [{ text: 'Dos espressos, por favor.', language: 'es' }])
        }).pipe(Effect.provide(testLayer))

        yield* Effect.gen(function* () {
          const reloaded = yield* HtmlPlay.make(App, {})
          yield* reloaded.expect(Locator.text('Two espressos, please')).toExist()
          yield* reloaded.expect(Locator.text('Dos espressos, por favor.')).toExist()
          yield* reloaded.expect(HtmlLocator.role('button', { name: 'Turn off auto-speak' })).toExist()
        }).pipe(Effect.provide(testLayer))
      }),
  )

  it.effect('guides first-time users through full-screen non-skippable onboarding and enters app after download', () =>
    Effect.gen(function* () {
      const historyLayer = HistoryStore.layerTest()
      const testLayer = Layer.mergeAll(
        TestHost.layer(),
        historyLayer,
        ChatTransport.layerTest([], 'unavailable', [], false),
        SpeechSynthesizer.layerTest([], []),
        SpeechInput.layerTest('', true, 'browser-speech', false),
      )

      yield* Effect.gen(function* () {
        const play = yield* HtmlPlay.make(App, {})
        yield* play.expect(Locator.text('Your offline travel helper.')).toExist()
        yield* play.expect(HtmlLocator.role('button', { name: 'Settings and offline models' })).toBeAbsent()
        yield* play.expect(HtmlLocator.role('button', { name: 'Tap or hold to speak English' })).toBeAbsent()
        yield* play.click(HtmlLocator.role('button', { name: 'Add language' }))
        yield* play.click(HtmlLocator.role('button', { name: /Slovenian/u, hidden: true }))
        yield* play.keydown('document', 'Escape')
        yield* play.expect(HtmlLocator.role('button', { name: 'Remove Slovenian' })).toExist()
        yield* play.click(HtmlLocator.role('button', { name: 'Continue' }))
        yield* play.expect(Locator.text('Download a local model.')).toExist()
        yield* play.click(HtmlLocator.role('button', { name: /Gemma 3 270M/u }))
        yield* play.click(HtmlLocator.role('button', { name: 'Download Gemma 3 270M' }))
        yield* play.expect(HtmlLocator.role('button', { name: 'Settings and offline models' })).toExist()
        yield* play.expect(HtmlLocator.role('button', { name: 'Tap or hold to speak English' })).toExist()
        yield* play.expect(Locator.text('Two espressos and still water, please.')).toExist()
      }).pipe(Effect.provide(testLayer))

      yield* Effect.gen(function* () {
        const reloaded = yield* HtmlPlay.make(App, {})
        yield* reloaded.expect(HtmlLocator.role('button', { name: 'Settings and offline models' })).toExist()
        yield* reloaded.expect(Locator.text('Two espressos and still water, please.')).toExist()
      }).pipe(Effect.provide(testLayer))
    }),
  )
})
