import { apiResponseHeaders } from './EdgeSecurity.ts'

const jsonResponse = (body: unknown, correlationId: string, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: apiResponseHeaders(correlationId, { 'content-type': 'application/json; charset=utf-8' }),
  })

export const makeRequestHandler = () => {
  return (request: Request): Response => {
    const url = new URL(request.url)
    const correlationId = request.headers.get('x-correlation-id') ?? crypto.randomUUID()
    if (request.method === 'GET' && url.pathname === '/api/health') {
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
}
