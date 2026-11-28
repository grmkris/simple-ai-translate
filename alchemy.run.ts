import * as Cloudflare from '@alchemy.run/cloudflare'
import TranslateWorkerLive, { TranslateWorker } from '@simple-ai-translate/server/worker'
import * as Alchemy from 'alchemy'
import { Effect } from 'effect'

const useLocalState = process.argv.includes('local') || process.env['ALCHEMY_STAGE'] === 'local'

export default Alchemy.Stack(
  'SimpleAiTranslate',
  {
    providers: Cloudflare.providers(),
    state: useLocalState ? Alchemy.localState() : Cloudflare.state({ workerName: 'simple-ai-translate-state' }),
  },
  Effect.gen(function* () {
    const worker = yield* TranslateWorker
    return { url: worker.url.as<string>() }
  }).pipe(Effect.provide(TranslateWorkerLive)),
)
