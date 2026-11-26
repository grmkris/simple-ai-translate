import { HtmlServer } from '@effect/ui/html'
import { Effect } from 'effect'
import { App } from './App.ts'

export const renderApp = () =>
  Effect.runPromise(HtmlServer.renderToHtml(App, {}, { static: true })).then(({ html, state }) => ({
    html,
    state: HtmlServer.serializeState(state),
  }))
