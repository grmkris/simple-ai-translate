import { DevTools } from '@effect/ui-devtools'
import { BrowserHost, HtmlHydrate } from '@effect/ui/html'
import { Effect, Layer, Option, Schema } from 'effect'
import { App } from './App.ts'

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

const Main = (
  Option.isSome(hydratedState)
    ? HtmlHydrate.hydrate(App, {}, root, hydratedState.value)
    : BrowserHost.mount(App, {}, root)
).pipe(Layer.provide(devToolsLayer))

Layer.launch(Main).pipe(Effect.runFork)
