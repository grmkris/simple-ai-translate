import { HtmlServer } from '@effect/ui/html'
import { Effect, Layer } from 'effect'
import { App } from './App.ts'
import { ChatTransport } from './chat/ChatClient.ts'
import { NearbyShare } from './share/WebRtcShare.ts'
import { HistoryStore } from './storage/HistoryStore.ts'
import { SpeechSynthesizer } from './tts/TtsService.ts'
import { SpeechInput } from './voice/SpeechInput.ts'

const SsrServices = Layer.mergeAll(
  ChatTransport.layerTest([]),
  HistoryStore.layerTest(),
  NearbyShare.layerTest(),
  SpeechSynthesizer.layerTest([]),
  SpeechInput.layerTest('', false),
)

export const renderApp = () =>
  Effect.runPromise(HtmlServer.renderToHtml(App, {}, { static: true }).pipe(Effect.provide(SsrServices))).then(
    ({ html, state }) => ({
      html,
      state: HtmlServer.serializeState(state),
    }),
  )
