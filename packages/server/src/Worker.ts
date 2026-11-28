import * as Cloudflare from '@alchemy.run/cloudflare'
import {
  SHARE_CODE_ALPHABET,
  SHARE_CODE_REGEX,
  ShareAnswerRequest,
  ShareCreateRequest,
  ShareIceRequest,
} from '@simple-ai-translate/protocol'
import * as Alchemy from 'alchemy'
import { RuntimeContext } from 'alchemy/RuntimeContext'
import { Effect, Layer, Logger, Option, Random, Schema } from 'effect'
import { HttpServerRequest } from 'effect/http/HttpServerRequest'
import * as HttpServerResponse from 'effect/http/HttpServerResponse'
import { ASSET_HEADERS_FILE, apiResponseHeaders } from './EdgeSecurity.ts'
import ShareRoomLive, { ShareRoom } from './ShareRoom.ts'

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

const decodeCreate = Schema.decodeUnknownOption(ShareCreateRequest)
const decodeAnswer = Schema.decodeUnknownOption(ShareAnswerRequest)
const decodeIce = Schema.decodeUnknownOption(ShareIceRequest)

const TranslateRuntime = Layer.mergeAll(
  Layer.effect(RuntimeContext, Cloudflare.Worker),
  Cloudflare.Telemetry({ headSamplingRate: 1 }),
  ShareRoomLive,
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

const generateShareCode = Effect.gen(function* () {
  let code = ''
  for (let i = 0; i < 6; i += 1) {
    const idx = yield* Random.nextIntBetween(0, SHARE_CODE_ALPHABET.length - 1)
    code += SHARE_CODE_ALPHABET.charAt(idx)
  }
  return code
})

const jsonResponse = (body: unknown, correlationId: string, status = 200) =>
  HttpServerResponse.jsonUnsafe(body, {
    status,
    headers: apiResponseHeaders(correlationId),
  })

const parseRoomPath = (pathname: string): { readonly code: string; readonly action: '' | 'answer' | 'ice' } | null => {
  const match = /^\/api\/share\/rooms\/([A-Z2-9]{6})(?:\/(answer|ice))?$/iu.exec(pathname)
  if (match === null) return null
  const code = (match[1] ?? '').toUpperCase()
  if (!SHARE_CODE_REGEX.test(code)) return null
  const rawAction = (match[2] ?? '').toLowerCase()
  const action = rawAction === 'answer' ? 'answer' : rawAction === 'ice' ? 'ice' : ''
  return { code, action }
}

const roomStateResponse = (state: unknown, correlationId: string) =>
  state === null
    ? jsonResponse({ error: 'Room not found or expired' }, correlationId, 404)
    : jsonResponse(state, correlationId, 200)

const readRequestJson = (request: HttpServerRequest) =>
  request.json.pipe(Effect.catch(() => Effect.succeed<unknown>(null)))

const handleCreateRoom = (
  request: HttpServerRequest,
  correlationId: string,
  rooms: Cloudflare.DurableObject<ShareRoom>,
) =>
  Effect.gen(function* () {
    const body = decodeCreate(yield* readRequestJson(request))
    if (Option.isNone(body)) return jsonResponse({ error: 'Invalid offer payload' }, correlationId, 400)
    const code = yield* generateShareCode
    yield* rooms.getByName(code).createOffer(body.value.offer, body.value.ice)
    return jsonResponse({ code }, correlationId, 201)
  })

const handleRoomAction = (
  request: HttpServerRequest,
  parsed: { readonly code: string; readonly action: '' | 'answer' | 'ice' },
  correlationId: string,
  rooms: Cloudflare.DurableObject<ShareRoom>,
) =>
  Effect.gen(function* () {
    const stub = rooms.getByName(parsed.code)
    if (request.method === 'GET' && parsed.action === '') {
      return roomStateResponse(yield* stub.getState(), correlationId)
    }
    if (request.method === 'POST' && parsed.action === 'answer') {
      const body = decodeAnswer(yield* readRequestJson(request))
      if (Option.isNone(body)) return jsonResponse({ error: 'Invalid answer payload' }, correlationId, 400)
      return roomStateResponse(yield* stub.setAnswer(body.value.answer, body.value.ice), correlationId)
    }
    if (request.method === 'POST' && parsed.action === 'ice') {
      const body = decodeIce(yield* readRequestJson(request))
      if (Option.isNone(body)) return jsonResponse({ error: 'Invalid ICE payload' }, correlationId, 400)
      return roomStateResponse(yield* stub.addIce(body.value.role, body.value.candidates), correlationId)
    }
    return null
  })

const routeShareRequest = (
  request: HttpServerRequest,
  pathname: string,
  correlationId: string,
  rooms: Cloudflare.DurableObject<ShareRoom>,
) => {
  if (request.method === 'POST' && pathname === '/api/share/rooms') {
    return handleCreateRoom(request, correlationId, rooms)
  }
  const parsed = parseRoomPath(pathname)
  return parsed === null ? Effect.succeed(null) : handleRoomAction(request, parsed, correlationId, rooms)
}

const translateProgram = Effect.gen(function* () {
  const shareRooms = yield* ShareRoom
  return {
    fetch: Effect.gen(function* () {
      const request = yield* HttpServerRequest
      const correlationId = yield* correlationIdFor(request)
      const pathname = new URL(request.url, 'http://worker.local').pathname
      return yield* Effect.gen(function* () {
        if (request.method === 'GET' && pathname === '/api/health') {
          return jsonResponse({ ok: true, service: 'simple-ai-translate', mode: 'local-only' }, correlationId)
        }
        const shareResp = yield* routeShareRequest(request, pathname, correlationId, shareRooms)
        if (shareResp !== null) return shareResp
        return jsonResponse({ error: 'Not found' }, correlationId, 404)
      }).pipe(
        Effect.withSpan('translate.http', {
          attributes: {
            'http.method': request.method,
            'http.route': pathname,
            'correlation.id': correlationId,
          },
        }),
      )
    }).pipe(Effect.provideService(Logger.CurrentLoggers, structuredLogs)),
  }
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
