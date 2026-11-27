import { ChatRequest, ChatStreamEvent, MODEL_FOR_MODE } from '@simple-ai-translate/protocol'
import { Option, Schema, Stream } from 'effect'
import { apiResponseHeaders } from './EdgeSecurity.ts'
import { TranslatorAgent } from './TranslatorAgent.ts'

const decodeChatRequest = Schema.decodeUnknownOption(ChatRequest)
const encodeEvent = Schema.encodeSync(Schema.fromJsonString(ChatStreamEvent))
const encoder = new TextEncoder()

export const encodeSseFrame = (event: ChatStreamEvent): Uint8Array => encoder.encode(`data: ${encodeEvent(event)}\n\n`)

const jsonResponse = (body: unknown, correlationId: string, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: apiResponseHeaders(correlationId, { 'content-type': 'application/json; charset=utf-8' }),
  })

export const makeRequestHandler = (options: {
  readonly agent: TranslatorAgent['Service'] | undefined
  readonly configured: boolean
}) => {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    const correlationId = request.headers.get('x-correlation-id') ?? crypto.randomUUID()
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return jsonResponse(
        {
          ok: true,
          service: 'simple-ai-translate',
          configured: options.configured,
          models: MODEL_FOR_MODE,
        },
        correlationId,
      )
    }
    if (request.method === 'POST' && url.pathname === '/api/chat/stream') {
      if (options.agent === undefined) {
        return jsonResponse(
          { error: 'ALIBABA_TOKEN_PLAN_API_KEY is not configured in the server environment.' },
          correlationId,
          503,
        )
      }
      const rawBody: unknown = await request.json().catch(() => undefined)
      const decoded = decodeChatRequest(rawBody)
      if (Option.isNone(decoded)) {
        return jsonResponse({ error: 'Invalid translation request payload.' }, correlationId, 400)
      }
      const eventStream = options.agent.streamTranslate(decoded.value).pipe(
        Stream.catch((error) => Stream.succeed<ChatStreamEvent>({ _tag: 'Error', message: error.reason })),
        Stream.map(encodeSseFrame),
      )
      const readable = Stream.toReadableStream(eventStream)
      return new Response(readable, {
        status: 200,
        headers: apiResponseHeaders(correlationId, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
        }),
      })
    }
    return jsonResponse({ error: 'Not found' }, correlationId, 404)
  }
}
