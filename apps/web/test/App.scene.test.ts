import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { App, AppMessage, TranslateText } from '../src/App.ts'

const translateButton = HtmlLocator.role('button', { name: 'Translate' })
const translatingButton = HtmlLocator.role('button', { name: 'Translating...' })
const output = HtmlLocator.role('status')

describe('App scene', () => {
  it.effect('shows running button label while TranslateText is in flight and renders output on completion', () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(App, {})
      scene
        .given({
          sourceText: 'Good evening',
          translatedText: '',
          sourceLanguage: 'en',
          targetLanguage: 'sl',
        })
        .click(translateButton)
        .expectExact(TranslateText)
        .expect(translatingButton)
        .toExist()
        .resolve(TranslateText, AppMessage.CompletedTranslate({ translatedText: '[Slovenian] Good evening' }))
        .expect(output)
        .toHaveText('[Slovenian] Good evening')
    }),
  )
})
