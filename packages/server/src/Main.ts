import { makeRequestHandler } from './HttpServer.ts'

const port = Number(Bun.env['API_PORT'] ?? '4775')
const host = Bun.env['API_HOST'] ?? '127.0.0.1'

const handler = makeRequestHandler()

const server = Bun.serve({
  hostname: host,
  port,
  idleTimeout: 120,
  fetch: handler,
})

process.stdout.write(`Simple AI Translate local API listening on http://${server.hostname}:${String(server.port)}\n`)
