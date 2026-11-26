import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing'
import { TestHost } from '@effect/ui/testing'
import { describe, it } from '@effect/vitest'
import { Effect } from 'effect'
import { TestClock } from 'effect/testing'
import { App } from '../src/App.ts'

const sourceInput = HtmlLocator.label('Source text')
const translateButton = HtmlLocator.role('button', { name: 'Translate' })
const output = HtmlLocator.role('status')

describe('App play', () => {
  it.effect('runs the real TranslateText command with TestClock and renders the result', () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(App, {})
      yield* play.type(sourceInput, 'Hello from Effect UI')
      yield* play.click(translateButton)
      yield* TestClock.adjust('149 millis')
      yield* play.expect(output).toHaveText('Translation appears here.')
      yield* TestClock.adjust('1 millis')
      yield* play.expect(output).toHaveText('[Slovenian] Hello from Effect UI')
    }).pipe(Effect.provide(TestHost.layer())),
  )
})
