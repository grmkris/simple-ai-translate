import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing'
import { Locator, TestHost } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect, Layer } from 'effect'
import { App } from '../src/App.ts'
import { ChatTransport } from '../src/chat/ChatClient.ts'
import { SpeechSynthesizer, type SpeakRequest } from '../src/tts/TtsService.ts'
import { SpeechInput } from '../src/voice/SpeechInput.ts'

describe('App play', () => {
  it.effect('drives hold-to-talk transcription, native ui-kit Switch and RadioGroup, streams, and auto-speaks', () =>
    Effect.gen(function* () {
      const spoken: Array<SpeakRequest> = []
      const testLayer = Layer.mergeAll(
        TestHost.layer(),
        ChatTransport.layerTest(
          [
            { _tag: 'Delta', text: 'Two espressos, please.\n~~~\ntoo eh-SPREH-sohz\n---\nDirect English phrasing.' },
            {
              _tag: 'Done',
              model: 'qwen4-max',
              source: 'cloud',
              speakText: 'Two espressos, please.',
              pronunciation: 'too eh-SPREH-sohz',
              speakLanguage: 'en',
            },
          ],
          'ready',
        ),
        SpeechSynthesizer.layerTest(spoken),
        SpeechInput.layerTest('Dva espressa, prosim', true, 'local-audio'),
      )

      yield* Effect.gen(function* () {
        const play = yield* HtmlPlay.make(App, {})
        yield* play.expect(Locator.text('On-device AI')).toExist()
        yield* play.click(HtmlLocator.role('radio', { name: 'Cloud deep' }))
        yield* play.click(HtmlLocator.role('switch', { name: 'Auto-speak translations' }))
        yield* play.click(HtmlLocator.role('button', { name: 'Hold to talk' }))
        yield* play.click(HtmlLocator.role('button', { name: 'Translate' }))
        yield* play.expect(Locator.text('Two espressos, please.')).toExist()
        yield* play.expect(Locator.text('too eh-SPREH-sohz')).toExist()
        yield* play.expect(Locator.text('Direct English phrasing.')).toExist()
        yield* play.expect(Locator.text('Kokoro WebGPU')).toExist()
        assert.deepStrictEqual(spoken, [{ text: 'Two espressos, please.', language: 'en' }])
      }).pipe(Effect.provide(testLayer))
    }),
  )
})
