import { expect } from 'bun:test'
import * as Cloudflare from '@alchemy.run/cloudflare'
import * as Test from '@alchemy.run/test/Bun'
import * as Alchemy from 'alchemy'
import { Effect } from 'effect'
import * as FetchHttpClient from 'effect/http/FetchHttpClient'
import * as HttpClient from 'effect/http/HttpClient'
import * as HttpClientRequest from 'effect/http/HttpClientRequest'
import TranslateWorkerLive, { TranslateWorker } from '../src/Worker.ts'

const Stack = Alchemy.Stack(
  'SimpleAiTranslateNative',
  {
    providers: Cloudflare.providers(),
    state: Alchemy.localState(),
  },
  Effect.gen(function* () {
    const worker = yield* TranslateWorker
    return {
      url: worker.url.as<string>(),
    }
  }).pipe(Effect.provide(TranslateWorkerLive)),
)

const native = Test.make({
  providers: Cloudflare.providers(),
  state: Alchemy.localState(),
  stage: 'local-native',
  dev: true,
  sidecar: { omitEnv: ['CLOUDFLARE_'] },
})

const stack = native.beforeAll(native.deploy(Stack), { timeout: 120_000 })
native.afterAll(native.destroy(Stack), { timeout: 60_000 })

native.test(
  'serves /api/health and offline PWA static assets with CSP through real workerd',
  Effect.gen(function* () {
    const { url } = yield* stack
    const client = yield* HttpClient.HttpClient

    const healthResponse = yield* client.execute(
      HttpClientRequest.get(`${url}/api/health`).pipe(
        HttpClientRequest.setHeader('x-correlation-id', 'native-health-1'),
      ),
    )
    expect(healthResponse.status).toBe(200)
    expect(healthResponse.headers['x-content-type-options']).toBe('nosniff')
    expect(healthResponse.headers['x-frame-options']).toBe('DENY')
    expect(healthResponse.headers['cache-control']).toBe('no-store')
    expect(healthResponse.headers['x-correlation-id']).toBe('native-health-1')
    const healthJson: unknown = yield* healthResponse.json
    expect(healthJson).toEqual({
      ok: true,
      service: 'simple-ai-translate',
      mode: 'local-only',
    })

    const documentResponse = yield* client.get(`${url}/`)
    expect(documentResponse.status).toBe(200)
    const documentHtml = yield* documentResponse.text
    expect(documentHtml).toContain('Pocket Translate')
    expect(documentHtml).toContain('/manifest.webmanifest')
    expect(documentHtml).toContain('<div id="root"></div>')
    const documentCsp = documentResponse.headers['content-security-policy'] ?? ''
    expect(documentCsp).toContain('huggingface.co')
    expect(documentCsp).toContain('wasm-unsafe-eval')

    const manifestResponse = yield* client.get(`${url}/manifest.webmanifest`)
    expect(manifestResponse.status).toBe(200)
    expect(manifestResponse.headers['cache-control']).toBe('no-cache')
    const swResponse = yield* client.get(`${url}/sw.js`)
    expect(swResponse.status).toBe(200)
    expect(swResponse.headers['cache-control']).toBe('no-cache')

    const missingApiResponse = yield* client.get(`${url}/api/unknown`)
    expect(missingApiResponse.status).toBe(404)
  }).pipe(Effect.provide(FetchHttpClient.layer)),
  { timeout: 60_000 },
)
