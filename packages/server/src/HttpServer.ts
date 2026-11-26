import { ChatRequest, ChatStreamEvent, MODEL_FOR_MODE } from '@simple-ai-translate/protocol'
import { Option, Schema, Stream } from 'effect'
import { TranslatorAgent } from './TranslatorAgent.ts'

const decodeChatRequest = Schema.decodeUnknownOption(ChatRequest)
const encodeEvent = Schema.encodeSync(Schema.fromJsonString(ChatStreamEvent))
const encoder = new TextEncoder()

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

const sseFrame = (event: ChatStreamEvent): Uint8Array => encoder.encode(`data: ${encodeEvent(event)}\n\n`)

export const makeRequestHandler = (options: {
  readonly agent: TranslatorAgent['Service'] | undefined
  readonly configured: boolean
}) => {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        service: 'simple-ai-translate',
        configured: options.configured,
        models: MODEL_FOR_MODE,
      })
    }
    if (request.method === 'POST' && url.pathname === '/api/chat/stream') {
      if (options.agent === undefined) {
        return jsonResponse({ error: 'ALIBABA_TOKEN_PLAN_API_KEY is not configured in the server environment.' }, 503)
      }
      const rawBody: unknown = await request.json().catch(() => undefined)
      const decoded = decodeChatRequest(rawBody)
      if (Option.isNone(decoded)) {
        return jsonResponse({ error: 'Invalid translation request payload.' }, 400)
      }
      const eventStream = options.agent.streamTranslate(decoded.value).pipe(
        Stream.catch((error) => Stream.succeed<ChatStreamEvent>({ _tag: 'Error', message: error.reason })),
        Stream.map(sseFrame),
      )
      const readable = Stream.toReadableStream(eventStream)
      return new Response(readable, {
        status: 200,
        headers: {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
        },
      })
    }
    return jsonResponse({ error: 'Not found' }, 404)
  }
}
