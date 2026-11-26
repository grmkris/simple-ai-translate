import { Effect, Layer, Option } from 'effect'
import { AlibabaClient } from './AlibabaClient.ts'
import { makeRequestHandler } from './HttpServer.ts'
import { TranslatorAgent } from './TranslatorAgent.ts'

const port = Number(Bun.env['API_PORT'] ?? '4775')
const host = Bun.env['API_HOST'] ?? '127.0.0.1'

const agentLayer = TranslatorAgent.layer.pipe(Layer.provide(AlibabaClient.layerFromEnv()))
const maybeAgent = await Effect.runPromise(
  Effect.serviceOption(TranslatorAgent).pipe(
    Effect.provide(agentLayer),
    Effect.catch(() => Effect.succeed(Option.none<TranslatorAgent['Service']>())),
  ),
)

const agent = Option.isSome(maybeAgent) ? maybeAgent.value : undefined
const handler = makeRequestHandler({ agent, configured: agent !== undefined })

const server = Bun.serve({
  hostname: host,
  port,
  idleTimeout: 120,
  fetch: handler,
})

process.stdout.write(
  `Simple AI Translate API listening on http://${server.hostname}:${String(server.port)} (alibaba=${agent !== undefined ? 'ready' : 'missing-key'})\n`,
)
