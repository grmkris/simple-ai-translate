import {
  SHARE_CODE_ALPHABET,
  SHARE_CODE_REGEX,
  ShareAnswerRequest,
  ShareCreateRequest,
  ShareIceRequest,
  type ShareRoomState,
} from '@simple-ai-translate/protocol'
import { Option, Schema } from 'effect'
import { apiResponseHeaders } from './EdgeSecurity.ts'

const ROOM_TTL_MS = 5 * 60 * 1_000
const decodeCreate = Schema.decodeUnknownOption(ShareCreateRequest)
const decodeAnswer = Schema.decodeUnknownOption(ShareAnswerRequest)
const decodeIce = Schema.decodeUnknownOption(ShareIceRequest)

const jsonResponse = (body: unknown, correlationId: string, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: apiResponseHeaders(correlationId, { 'content-type': 'application/json; charset=utf-8' }),
  })

const randomCode = (): string => {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  let out = ''
  for (const byte of bytes) {
    out += SHARE_CODE_ALPHABET.charAt(byte % SHARE_CODE_ALPHABET.length)
  }
  return out
}

const parseSharePath = (pathname: string): { readonly code: string; readonly action: '' | 'answer' | 'ice' } | null => {
  const match = /^\/api\/share\/rooms\/([A-Z2-9]{6})(?:\/(answer|ice))?$/iu.exec(pathname)
  if (match === null) return null
  const code = (match[1] ?? '').toUpperCase()
  if (!SHARE_CODE_REGEX.test(code)) return null
  const rawAction = (match[2] ?? '').toLowerCase()
  return { code, action: rawAction === 'answer' ? 'answer' : rawAction === 'ice' ? 'ice' : '' }
}

const readJsonSafe = async (request: Request): Promise<unknown> => {
  try {
    return await request.json()
  } catch {
    return null
  }
}

const createLocalRoom = async (
  request: Request,
  correlationId: string,
  rooms: Map<string, ShareRoomState>,
): Promise<Response> => {
  const body = decodeCreate(await readJsonSafe(request))
  if (Option.isNone(body)) return jsonResponse({ error: 'Invalid offer payload' }, correlationId, 400)
  const code = randomCode()
  rooms.set(code, {
    offer: body.value.offer,
    answer: null,
    hostIce: [...body.value.ice],
    peerIce: [],
    expiresAt: Date.now() + ROOM_TTL_MS,
  })
  return jsonResponse({ code }, correlationId, 201)
}

const updateLocalRoom = async (
  request: Request,
  parsed: { readonly code: string; readonly action: '' | 'answer' | 'ice' },
  room: ShareRoomState,
  correlationId: string,
  rooms: Map<string, ShareRoomState>,
): Promise<Response | null> => {
  if (request.method === 'GET' && parsed.action === '') return jsonResponse(room, correlationId, 200)
  if (request.method === 'POST' && parsed.action === 'answer') {
    const body = decodeAnswer(await readJsonSafe(request))
    if (Option.isNone(body)) return jsonResponse({ error: 'Invalid answer payload' }, correlationId, 400)
    const updated: ShareRoomState = {
      ...room,
      answer: body.value.answer,
      peerIce: [...new Set([...room.peerIce, ...body.value.ice])].slice(0, 64),
    }
    rooms.set(parsed.code, updated)
    return jsonResponse(updated, correlationId, 200)
  }
  if (request.method === 'POST' && parsed.action === 'ice') {
    const body = decodeIce(await readJsonSafe(request))
    if (Option.isNone(body)) return jsonResponse({ error: 'Invalid ICE payload' }, correlationId, 400)
    const updated: ShareRoomState =
      body.value.role === 'host'
        ? { ...room, hostIce: [...new Set([...room.hostIce, ...body.value.candidates])].slice(0, 64) }
        : { ...room, peerIce: [...new Set([...room.peerIce, ...body.value.candidates])].slice(0, 64) }
    rooms.set(parsed.code, updated)
    return jsonResponse(updated, correlationId, 200)
  }
  return null
}

const handleShareApi = async (
  request: Request,
  pathname: string,
  correlationId: string,
  rooms: Map<string, ShareRoomState>,
): Promise<Response | null> => {
  if (request.method === 'POST' && pathname === '/api/share/rooms') {
    return createLocalRoom(request, correlationId, rooms)
  }
  const parsed = parseSharePath(pathname)
  if (parsed === null) return null
  const existing = rooms.get(parsed.code)
  if (existing === undefined || Date.now() > existing.expiresAt) {
    rooms.delete(parsed.code)
    return jsonResponse({ error: 'Room not found or expired' }, correlationId, 404)
  }
  return updateLocalRoom(request, parsed, existing, correlationId, rooms)
}

export const makeRequestHandler = () => {
  const rooms = new Map<string, ShareRoomState>()
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    const correlationId = request.headers.get('x-correlation-id') ?? crypto.randomUUID()
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return jsonResponse({ ok: true, service: 'simple-ai-translate', mode: 'local-only' }, correlationId)
    }
    const shareResp = await handleShareApi(request, url.pathname, correlationId, rooms)
    if (shareResp !== null) return shareResp
    return jsonResponse({ error: 'Not found' }, correlationId, 404)
  }
}
