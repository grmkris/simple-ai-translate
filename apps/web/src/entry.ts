import './app.css'
import { DevTools } from '@effect/ui-devtools'
import { BrowserHost, HtmlHydrate } from '@effect/ui/html'
import { Effect, Layer, Option, Schema } from 'effect'
import { App } from './App.ts'
import { ChatTransport } from './chat/ChatClient.ts'
import { NearbyShare } from './share/WebRtcShare.ts'
import { HistoryStore } from './storage/HistoryStore.ts'
import { SpeechSynthesizer } from './tts/TtsService.ts'
import { SpeechInput } from './voice/SpeechInput.ts'

const HydratedState = Schema.StructWithRest(
  Schema.Struct({
    '~deferred': Schema.optional(Schema.Array(Schema.String)),
    '~query': Schema.optional(Schema.Unknown),
    '~reported': Schema.optional(Schema.Record(Schema.String, Schema.Unknown)),
    '~static': Schema.optional(Schema.Boolean),
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
)
const decodeHydratedState = Schema.decodeUnknownOption(Schema.fromJsonString(HydratedState))

const root = document.getElementById('root')
if (root === null) throw new Error('Missing #root element')

const stateText = document.getElementById('state')?.textContent ?? ''
const hydratedState = stateText.length > 0 ? decodeHydratedState(stateText) : Option.none()
const devToolsLayer = import.meta.env.DEV
  ? DevTools.layer({ position: 'BottomRight', webMcp: { dispatch: true } })
  : Layer.empty

const Services = Layer.mergeAll(
  ChatTransport.layerLive,
  HistoryStore.layerBrowser,
  NearbyShare.layerBrowser,
  SpeechSynthesizer.layerBrowser,
  SpeechInput.layerBrowser,
  devToolsLayer,
)

const Main = (
  Option.isSome(hydratedState)
    ? HtmlHydrate.hydrate(App, {}, root, hydratedState.value)
    : BrowserHost.mount(App, {}, root)
).pipe(Layer.provide(Services))

Layer.launch(Main).pipe(Effect.runFork)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => undefined)
}
