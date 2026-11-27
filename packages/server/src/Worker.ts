import * as Cloudflare from '@alchemy.run/cloudflare'
import { ChatRequest, ChatStreamEvent, MODEL_FOR_MODE } from '@simple-ai-translate/protocol'
import * as Alchemy from 'alchemy'
import { RuntimeContext } from 'alchemy/RuntimeContext'
import { Effect, Layer, Logger, Option, Random, Redacted, Schema, Stream } from 'effect'
import { HttpServerRequest } from 'effect/http/HttpServerRequest'
import * as HttpServerResponse from 'effect/http/HttpServerResponse'
import { ALIBABA_TOKEN_PLAN_BASE_URL, AlibabaClient, makeAlibabaClient } from './AlibabaClient.ts'
import { ASSET_HEADERS_FILE, apiResponseHeaders } from './EdgeSecurity.ts'
import { encodeSseFrame } from './HttpServer.ts'
import { TranslatorAgent } from './TranslatorAgent.ts'

const decodeChatRequest = Schema.decodeUnknownEffect(ChatRequest)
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

const envRecord = (env: unknown): Record<string, unknown> =>
  typeof env === 'object' && env !== null ? Object.fromEntries(Object.entries(env)) : {}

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

const handleStreamRequest = (request: HttpServerRequest, env: Record<string, unknown>, correlationId: string) =>
  Effect.gen(function* () {
    const apiKey = env['ALIBABA_TOKEN_PLAN_API_KEY']
    if (!isNonEmptyString(apiKey)) {
      return jsonResponse(
        { error: 'ALIBABA_TOKEN_PLAN_API_KEY is not configured in the Worker environment.' },
        correlationId,
        503,
      )
    }
    const baseUrlRaw = env['ALIBABA_TOKEN_PLAN_BASE_URL']
    const baseUrl = isNonEmptyString(baseUrlRaw) ? baseUrlRaw.trim() : ALIBABA_TOKEN_PLAN_BASE_URL
    const parsedBody = yield* request.json.pipe(Effect.option)
    if (Option.isNone(parsedBody)) {
      return jsonResponse({ error: 'Invalid translation request payload.' }, correlationId, 400)
    }
    const decoded = yield* decodeChatRequest(parsedBody.value).pipe(Effect.option)
    if (Option.isNone(decoded)) {
      return jsonResponse({ error: 'Invalid translation request payload.' }, correlationId, 400)
    }
    const clientLayer = Layer.succeed(AlibabaClient, makeAlibabaClient({ baseUrl, apiKey: Redacted.make(apiKey) }))
    const agentLayer = TranslatorAgent.layer.pipe(Layer.provide(clientLayer))
    const agent = yield* TranslatorAgent.pipe(Effect.provide(agentLayer))
    const eventStream = agent.streamTranslate(decoded.value).pipe(
      Stream.catch((error) => Stream.succeed<ChatStreamEvent>({ _tag: 'Error', message: error.reason })),
      Stream.map(encodeSseFrame),
    )
    return HttpServerResponse.stream(eventStream, {
      status: 200,
      contentType: 'text/event-stream; charset=utf-8',
      headers: apiResponseHeaders(correlationId, {
        'cache-control': 'no-cache, no-transform',
      }),
    })
  })

const routeRequest = (request: HttpServerRequest, env: Record<string, unknown>, correlationId: string) =>
  Effect.gen(function* () {
    const pathname = new URL(request.url, 'http://worker.local').pathname
    if (request.method === 'GET' && pathname === '/api/health') {
      return jsonResponse(
        {
          ok: true,
          service: 'simple-ai-translate',
          configured: isNonEmptyString(env['ALIBABA_TOKEN_PLAN_API_KEY']),
          models: MODEL_FOR_MODE,
        },
        correlationId,
      )
    }
    if (request.method === 'POST' && pathname === '/api/chat/stream') {
      return yield* handleStreamRequest(request, env, correlationId)
    }
    return jsonResponse({ error: 'Not found' }, correlationId, 404)
  })

const translateProgram = Effect.succeed({
  fetch: Effect.gen(function* () {
    const request = yield* HttpServerRequest
    const env = envRecord(yield* Cloudflare.Workers.WorkerEnvironment)
    const correlationId = yield* correlationIdFor(request)
    const pathname = new URL(request.url, 'http://worker.local').pathname
    return yield* routeRequest(request, env, correlationId).pipe(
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
