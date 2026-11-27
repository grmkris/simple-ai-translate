import * as Cloudflare from '@alchemy.run/cloudflare'
import TranslateWorkerLive, { TranslateWorker } from '@simple-ai-translate/server/worker'
import * as Alchemy from 'alchemy'
import { Config, Effect, Option } from 'effect'

const optionalConfigEnv = Effect.gen(function* () {
  const apiKey = yield* Config.Redacted('ALIBABA_TOKEN_PLAN_API_KEY').pipe(Config.option)
  const baseUrl = yield* Config.String('ALIBABA_TOKEN_PLAN_BASE_URL').pipe(Config.option)
  return {
    ...(Option.isSome(apiKey) ? { ALIBABA_TOKEN_PLAN_API_KEY: apiKey.value } : {}),
    ...(Option.isSome(baseUrl) ? { ALIBABA_TOKEN_PLAN_BASE_URL: baseUrl.value } : {}),
  }
})

const useLocalState = process.argv.includes('local') || process.env['ALCHEMY_STAGE'] === 'local'

export default Alchemy.Stack(
  'SimpleAiTranslate',
  {
    providers: Cloudflare.providers(),
    state: useLocalState ? Alchemy.localState() : Cloudflare.state({ workerName: 'simple-ai-translate-state' }),
  },
  Effect.gen(function* () {
    const worker = yield* TranslateWorker
    const env = yield* optionalConfigEnv
    yield* worker.bind('RuntimeConfiguration', { env })
    return { url: worker.url.as<string>() }
  }).pipe(Effect.provide(TranslateWorkerLive)),
)
