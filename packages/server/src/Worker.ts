import * as Cloudflare from '@alchemy.run/cloudflare'
import * as Alchemy from 'alchemy'
import { RuntimeContext } from 'alchemy/RuntimeContext'
import { Effect, Layer, Logger, Random } from 'effect'
import { HttpServerRequest } from 'effect/http/HttpServerRequest'
import * as HttpServerResponse from 'effect/http/HttpServerResponse'
import { ASSET_HEADERS_FILE, apiResponseHeaders } from './EdgeSecurity.ts'

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

const TranslateRuntime = Layer.mergeAll(
  Layer.effect(RuntimeContext, Cloudflare.Worker),
  Cloudflare.Telemetry({ headSamplingRate: 1 }),
)

const structuredLogs: ReadonlySet<Logger.Logger<unknown, unknown>> = new Set([Logger.consoleStructured])

export class TranslateWorker extends Cloudflare.Worker<TranslateWorker, Cloudflare.WorkerShape>()('TranslateWorker') {}

export const translateWorkerOptions = (main: string) => ({
  main,
  compatibility: { date: '2026-11-27' },
  assets: {
    directory: 'apps/web/dist',
    runWorkerFirst: ['/api/*'],
    notFoundHandling: 'single-page-application' as const,
    headers: ASSET_HEADERS_FILE,
  },
  workersDev: true,
  observability: {
    enabled: true,
    redactQueryString: true,
    logs: { enabled: true, invocationLogs: true },
    traces: { enabled: true, headSamplingRate: 1 },
  },
})

const correlationIdFor = (request: HttpServerRequest) =>
  Effect.gen(function* () {
    const incoming = request.headers['x-correlation-id'] ?? request.headers['cf-ray']
    if (isNonEmptyString(incoming)) return incoming.trim()
    const suffix = yield* Random.nextIntBetween(100_000_000, 999_999_999)
    return `sat-${String(suffix)}`
  })

const jsonResponse = (body: unknown, correlationId: string, status = 200) =>
  HttpServerResponse.jsonUnsafe(body, {
    status,
    headers: apiResponseHeaders(correlationId),
  })

const routeRequest = (request: HttpServerRequest, correlationId: string) => {
  const pathname = new URL(request.url, 'http://worker.local').pathname
  if (request.method === 'GET' && pathname === '/api/health') {
    return jsonResponse(
      {
        ok: true,
        service: 'simple-ai-translate',
        mode: 'local-only',
      },
      correlationId,
    )
  }
  return jsonResponse({ error: 'Not found' }, correlationId, 404)
}

const translateProgram = Effect.succeed({
  fetch: Effect.gen(function* () {
    const request = yield* HttpServerRequest
    const correlationId = yield* correlationIdFor(request)
    const pathname = new URL(request.url, 'http://worker.local').pathname
    return yield* Effect.succeed(routeRequest(request, correlationId)).pipe(
      Effect.withSpan('translate.http', {
        attributes: {
          'http.method': request.method,
          'http.route': pathname,
          'correlation.id': correlationId,
        },
      }),
    )
  }).pipe(Effect.provideService(Logger.CurrentLoggers, structuredLogs)),
})

const PROD_CUSTOM_DOMAIN = {
  name: 't.kris.gg',
  zoneName: 'kris.gg',
} as const

export default TranslateWorker.make(
  Effect.gen(function* () {
    const stage = yield* Alchemy.Stage
    return {
      ...translateWorkerOptions(import.meta.url),
      ...(stage === 'prod' ? { domain: PROD_CUSTOM_DOMAIN } : {}),
    }
  }),
  translateProgram.pipe(Effect.provide(TranslateRuntime)),
)
