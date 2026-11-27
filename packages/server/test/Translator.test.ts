import { describe, expect, it } from '@effect/vitest'
import { Effect, Layer, Redacted, Schema, Stream } from 'effect'
import {
  ALIBABA_TOKEN_PLAN_BASE_URL,
  API_CSP,
  ASSET_HEADERS_FILE,
  AlibabaClient,
  DOCUMENT_CSP,
  apiResponseHeaders,
  buildCompletionMessages,
  checkHealth,
  makeAlibabaClient,
  makeRequestHandler,
  TranslatorAgent,
} from '../src/index.ts'

const decodeBody = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)))

const sseStreamOf = (lines: ReadonlyArray<string>): ReadableStream<Uint8Array> => {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(line))
      controller.close()
    },
  })
}

describe('AlibabaClient and TranslatorAgent', () => {
  it.effect('sends multimodal image_url payloads and streams SSE tokens with enable_thinking disabled', () =>
    Effect.gen(function* () {
      let capturedUrl = ''
      let capturedBody: Record<string, unknown> = {}
      const client = makeAlibabaClient({
        baseUrl: ALIBABA_TOKEN_PLAN_BASE_URL,
        apiKey: Redacted.make('test-token-not-real'),
        fetch: async (url, init) => {
          capturedUrl = url
          capturedBody = decodeBody(typeof init.body === 'string' ? init.body : '{}')
          return new Response(
            sseStreamOf([
              'data: {"choices":[{"delta":{"content":"Kavo z mlekom, prosim."}}]}\n\n',
              'data: {"choices":[{"delta":{"content":"\\n~~~\\nKAH-voh z MLEH-kom, PROH-seem\\n---\\nPolite phrase.\\nlang:sl"}}]}\n\n',
              'data: [DONE]\n\n',
            ]),
            { status: 200, headers: { 'content-type': 'text/event-stream' } },
          )
        },
      })
      const agentLayer = TranslatorAgent.layer.pipe(Layer.provide(Layer.succeed(AlibabaClient, client)))
      const events = yield* Effect.gen(function* () {
        const agent = yield* TranslatorAgent
        return yield* Stream.runCollect(
          agent.streamTranslate({
            messages: [
              {
                role: 'user',
                text: 'Order coffee with milk',
                images: [
                  {
                    id: 'p1',
                    name: 'cafe.jpg',
                    mimeType: 'image/jpeg',
                    dataUrl: 'data:image/jpeg;base64,AAAA',
                  },
                ],
              },
            ],
            nativeLanguage: 'en',
            targetLanguage: 'sl',
            mode: 'instant',
          }),
        )
      }).pipe(Effect.provide(agentLayer))

      expect(capturedUrl).toBe(`${ALIBABA_TOKEN_PLAN_BASE_URL}/chat/completions`)
      expect(capturedBody['model']).toBe('qwen3.8-flash')
      expect(capturedBody['enable_thinking']).toBe(false)
      expect(capturedBody['stream']).toBe(true)

      expect(events).toEqual([
        { _tag: 'Delta', text: 'Kavo z mlekom, prosim.' },
        { _tag: 'Delta', text: '\n~~~\nKAH-voh z MLEH-kom, PROH-seem\n---\nPolite phrase.\nlang:sl' },
        {
          _tag: 'Done',
          model: 'qwen3.8-flash',
          source: 'cloud',
          speakText: 'Kavo z mlekom, prosim.',
          pronunciation: 'KAH-voh z MLEH-kom, PROH-seem',
          speakLanguage: 'sl',
        },
      ])
    }),
  )

  it.effect('serves /api/health and /api/chat/stream through makeRequestHandler', () =>
    Effect.gen(function* () {
      const agent = yield* TranslatorAgent
      const handler = makeRequestHandler({ agent, configured: true })
      const health = yield* Effect.promise(() => handler(new Request('http://127.0.0.1/api/health')))
      expect(health.status).toBe(200)

      const streamRes = yield* Effect.promise(() =>
        handler(
          new Request('http://127.0.0.1/api/chat/stream', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              messages: [{ role: 'user', text: 'Where is the train?', images: [] }],
              nativeLanguage: 'en',
              targetLanguage: 'ja',
              mode: 'deep',
            }),
          }),
        ),
      )
      expect(streamRes.status).toBe(200)
      const bodyText = yield* Effect.promise(() => streamRes.text())
      expect(bodyText).toContain('電車はどこですか？')
      expect(bodyText).toContain('"model":"qwen4-max"')
      expect(
        buildCompletionMessages({
          messages: [
            {
              role: 'user',
              text: '',
              images: [{ id: '1', name: 'sign.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,AAAA' }],
            },
          ],
          nativeLanguage: 'en',
          targetLanguage: 'ja',
          mode: 'instant',
        }),
      ).toHaveLength(2)
      const status = yield* checkHealth
      expect(status.ok).toBe(true)

      const headers = apiResponseHeaders('req-1')
      expect(headers['content-security-policy']).toBe(API_CSP)
      expect(headers['x-correlation-id']).toBe('req-1')
      expect(DOCUMENT_CSP).toContain('huggingface.co')
      expect(ASSET_HEADERS_FILE).toContain('public, max-age=31536000, immutable')
    }).pipe(Effect.provide(TranslatorAgent.layer.pipe(Layer.provide(AlibabaClient.layerTest(['電車はどこですか？']))))),
  )
})
