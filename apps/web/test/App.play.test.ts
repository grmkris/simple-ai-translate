import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing'
import { Locator, TestHost } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect, Layer } from 'effect'
import { App } from '../src/App.ts'
import { ChatTransport } from '../src/chat/ChatClient.ts'
import { SpeechSynthesizer, type SpeakRequest } from '../src/tts/TtsService.ts'

describe('App play', () => {
  it.effect('toggles native ui-kit Switch and RadioGroup, streams translation, and auto-speaks', () =>
    Effect.gen(function* () {
      const spoken: Array<SpeakRequest> = []
      const testLayer = Layer.mergeAll(
        TestHost.layer(),
        ChatTransport.layerTest([
          { _tag: 'Delta', text: 'Two espressos, please.' },
          { _tag: 'Delta', text: '\n---\nDirect English phrasing.' },
          { _tag: 'Done', model: 'qwen4-max', speakText: 'Two espressos, please.', speakLanguage: 'en' },
        ]),
        SpeechSynthesizer.layerTest(spoken),
      )

      yield* Effect.gen(function* () {
        const play = yield* HtmlPlay.make(App, {})
        yield* play.click(HtmlLocator.role('radio', { name: 'Deep' }))
        yield* play.click(HtmlLocator.role('switch', { name: 'Auto-speak translations' }))
        yield* play.type(HtmlLocator.label('Message to translate'), 'Dva espressa, prosim')
        yield* play.click(HtmlLocator.role('button', { name: 'Send' }))
        yield* play.expect(Locator.text('Two espressos, please.')).toExist()
        yield* play.expect(Locator.text('Direct English phrasing.')).toExist()
        yield* play.expect(Locator.text('Kokoro WebGPU')).toExist()
        assert.deepStrictEqual(spoken, [{ text: 'Two espressos, please.', language: 'en' }])
      }).pipe(Effect.provide(testLayer))
    }),
  )
})
