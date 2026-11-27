import { Option, Schema } from 'effect'

const RequestBody = Schema.Struct({
  model: Schema.String,
  enable_thinking: Schema.Boolean,
  messages: Schema.Array(Schema.Unknown),
})
const decodeBody = Schema.decodeUnknownOption(RequestBody)

const sseBytes = (chunks: ReadonlyArray<string>): ReadableStream<Uint8Array> => {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`))
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'))
      controller.close()
    },
  })
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === 'POST' && url.pathname.endsWith('/chat/completions')) {
      const auth = request.headers.get('authorization')
      if (auth !== 'Bearer native-test-alibaba-key') {
        return new Response('Unauthorized', { status: 401 })
      }
      const raw: unknown = await request.json().catch(() => undefined)
      const parsed = decodeBody(raw)
      if (Option.isNone(parsed)) {
        return new Response('Bad payload', { status: 400 })
      }
      const model = parsed.value.model
      return new Response(
        sseBytes([
          'Kavo z mlekom, prosim.',
          `\n~~~\nKAH-voh z MLEH-kom\n---\nModel: ${model}; thinking=${String(parsed.value.enable_thinking)}\nlang:sl`,
        ]),
        {
          status: 200,
          headers: { 'content-type': 'text/event-stream; charset=utf-8' },
        },
      )
    }
    return new Response('Not found', { status: 404 })
  },
}
