import { HtmlServer } from '@effect/ui/html'
import { Effect, Layer } from 'effect'
import { App } from './App.ts'
import { ChatTransport } from './chat/ChatClient.ts'
import { SpeechSynthesizer } from './tts/TtsService.ts'

const SsrServices = Layer.mergeAll(ChatTransport.layerTest([]), SpeechSynthesizer.layerTest([]))

export const renderApp = () =>
  Effect.runPromise(HtmlServer.renderToHtml(App, {}, { static: true }).pipe(Effect.provide(SsrServices))).then(
    ({ html, state }) => ({
      html,
      state: HtmlServer.serializeState(state),
    }),
  )
