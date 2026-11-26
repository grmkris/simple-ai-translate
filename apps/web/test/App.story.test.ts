import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App, AppMessage, TranslateText } from '../src/App.ts'

describe('App story', () => {
  it.effect('dispatches TranslateText and stores the completed translation', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .send(AppMessage.UpdatedSourceText({ value: 'Hello world' }))
        .send(AppMessage.ClickedTranslate())
        .expectExact(TranslateText)
        .resolve(TranslateText, AppMessage.CompletedTranslate({ translatedText: '[Slovenian] Hello world' }))
      assert.strictEqual(story.model.translatedText, '[Slovenian] Hello world')
    }),
  )

  it.effect('swaps languages and text', () =>
    Effect.gen(function* () {
      const story = yield* Story.make(App, {})
      story
        .given({
          sourceText: 'Hello',
          translatedText: 'Pozdravljen',
          sourceLanguage: 'en',
          targetLanguage: 'sl',
        })
        .send(AppMessage.ClickedSwapLanguages())
      assert.strictEqual(story.model.sourceLanguage, 'sl')
      assert.strictEqual(story.model.targetLanguage, 'en')
      assert.strictEqual(story.model.sourceText, 'Pozdravljen')
      assert.strictEqual(story.model.translatedText, 'Hello')
    }),
  )
})
