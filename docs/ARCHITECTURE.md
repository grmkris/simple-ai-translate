# Architecture (`simple-ai-translate`)

## Dependency DAG

```text
apps/web (@simple-ai-translate/web)           ──► packages/protocol (@simple-ai-translate/protocol)
packages/server (@simple-ai-translate/server) ──► packages/protocol (@simple-ai-translate/protocol)
alchemy.run.ts                                ──► packages/server/worker (@simple-ai-translate/server/worker)
```

`tools/graph-check.ts` enforces this directed graph statically on every static check and CI run:

- `apps/web/src/entry.ts` and its entire transitive closure must remain browser-safe (zero `node:*`, `bun:*`, `cloudflare:*`, `@alchemy.run/cloudflare`, `@effect/platform-node`, `@effect/platform-bun`, `@effect/sql-*`, `drizzle-orm`, or `packages/server` imports).
- Workspace cross-imports must go through declared `package.json` `exports` and `workspace:*` dependencies.

## Frontend: Native Effect UI + `@effect/ui-kit` + `zyzz`

- **Components**: Self-contained Elm Architecture units (`Html.component`) with Schema-typed `props`, `model`, `message`, and optional `events`. Side effects are explicit `Command` values (`ChatStream`, `SpeechSynthesizer`) and `Subscription` streams.
- **Headless controls**: Native `@effect/ui-kit` `Switch` (Auto-speak) and `RadioGroup` (Instant/Deep mode) supply accessible ARIA roles, keyboard navigation, and focus management while remaining 100% compatible with Effect UI DevTools Time Travel, SSR, and browserless `HtmlPlay` tests.
- **Styling**: `apps/web/src/zyzz.config.ts` defines all design tokens (`color` with light/dark pairs, typography, spacing, radii, shadows, motion). `apps/web/src/Styled.ts` adapts `zyzz` `output: 'html'` objects onto Effect UI element builders.
- **In-browser TTS**: `apps/web/src/tts/kokoro.worker.ts` lazily loads `kokoro-js` (`onnx-community/Kokoro-82M-v1.0-ONNX`) in a dedicated Web Worker (auto-selecting WebGPU `fp32` or WASM `q8`), isolated from the initial client bundle. Languages outside Kokoro's voice set fall back transparently to browser `speechSynthesis` with BCP-47 tags.
- **Testing pyramid**:
  1. `*.story.test.ts` (`Story.make`): pure state-machine transitions and issued Commands.
  2. `*.scene.test.ts` (`HtmlScene.make` + `HtmlLocator`): view markup, ARIA roles/labels, and interactive state.
  3. `*.play.test.ts` (`HtmlPlay.make` + `TestClock`): full flows driving native `role="radio"` / `role="switch"` controls and real Layers with zero browser overhead.

## Edge & Backend: Alchemy v2 + Cloudflare Workers + Effect 4

- **Single-origin Cloudflare Worker (`packages/server/src/Worker.ts`)**:
  - Effect-native Alchemy v2 Worker (`TranslateWorker`) composed with `Cloudflare.Telemetry({ headSamplingRate: 1 })`, `Logger.consoleStructured`, and `compatibility: { date: '2026-11-27' }`.
  - Serves `apps/web/dist` directly from Cloudflare's Static Assets layer (zero Worker CPU cost for HTML/JS/CSS) with `runWorkerFirst: ['/api/*']` and `notFoundHandling: 'single-page-application'`.
  - Streams `POST /api/chat/stream` via `HttpServerResponse.stream` directly from `TranslatorAgent` -> `AlibabaClient` (Alibaba Token Plan `qwen3.8-flash` / `qwen4-max`) with zero buffering and zero `Effect.run*` calls.
- **Edge Security (`packages/server/src/EdgeSecurity.ts`)**:
  - Single source of truth generating both API response headers (`Cache-Control: no-store`, strict API CSP, `X-Correlation-Id`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) and the Static Assets `_headers` policy (immutable caching for `/assets/*`, document CSP permitting `'wasm-unsafe-eval'`, `blob:`, `data:`, and Hugging Face Kokoro weight hosts).
- **Infrastructure (`alchemy.run.ts`)**:
  - Declares the `SimpleAiTranslate` Alchemy Stack, binding `ALIBABA_TOKEN_PLAN_API_KEY` as a Cloudflare `secret_text` (`Redacted`) and optional `ALIBABA_TOKEN_PLAN_BASE_URL`. Uses `Alchemy.localState()` locally and `Cloudflare.state()` for `dev`/`prod` stages.
- **Native `workerd` acceptance testing (`packages/server/test/Runtime.native.test.ts`)**:
  - Uses `@alchemy.run/test/Bun` to deploy `TranslateWorker` + `MockAlibabaWorker` into real `workerd` and verify `/api/health`, static assets + document CSP, streaming SSE translation, 400 validation, and 404 API isolation.
- **Bundle budgets (`tools/bundle-check.ts`, `tools/budgets.json`)**:
  - Enforces browser gzip budgets AND measures `TranslateWorker` entry/upload bytes through `@alchemy.run/cloudflare/Workers/Sources/Rolldown`.
