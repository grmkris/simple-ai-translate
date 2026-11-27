# Status (`simple-ai-translate`)

## Current milestone: Task 0.3 (Native `@effect/ui-kit` + Alchemy v2 / Cloudflare Workers)

Complete and verified:

- **Setup 0.1** (`c087eae`): Bun 1.4.4 + Effect 4.1.5 + Effect UI (`87a704b`) + `zyzz` + Vite 8 + Vitest 5 + `@effect/tsgo` (`tsrs`) + type-aware `oxlint` (`tsrs-lint`) + `repoagents` + parallel SHA-pinned GitHub Actions CI.
- **Multimodal travel translator chat + Kokoro TTS** (`e6e98ad`):
  - 18 travel languages with BCP-47 tags (`packages/protocol/src/Language.ts`), multimodal `ChatRequest` / `ImageAttachment` / `ChatStreamEvent` schemas (`packages/protocol/src/Chat.ts`).
  - Alibaba Token Plan client (`https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1`, `ALIBABA_TOKEN_PLAN_API_KEY`) supporting streaming SSE, multimodal `image_url` vision inputs, `qwen3.8-flash` (Instant mode, `enable_thinking: false`), and `qwen4-max` (Deep mode).
  - Multimodal chat composer (camera/photo picker, client-side JPEG downscaling to 1280px, streaming translation cards splitting primary speakable translation from concise cultural notes, one-tap Speak/Stop and Copy).
  - In-browser Kokoro TTS (`apps/web/src/tts/kokoro.worker.ts` + `TtsService.ts`): lazy-loaded `kokoro-js` (`onnx-community/Kokoro-82M-v1.0-ONNX`) in a Web Worker with WebGPU (`fp32`) auto-detection, WASM (`q8`) fallback, and browser `speechSynthesis` BCP-47 fallback.
- **Native `@effect/ui-kit` controls** (`a1c1cb3`):
  - Removed experimental Vercel Labs UI SDK (`@ui-sdk/core`, `@ui-sdk/web`) in favor of native `@effect/ui-kit` `Switch` and `RadioGroup`, shrinking the initial client bundle by 12.5 KB gzip (to 103.2 KB gzip) and preserving DevTools Time Travel, SSR, and browserless `HtmlPlay` coverage.
- **Alchemy v2 + Cloudflare Workers deployment**:
  - Single-origin Effect-native `TranslateWorker` (`packages/server/src/Worker.ts`) with `Cloudflare.Telemetry`, structured JSON logs, Static Assets (`apps/web/dist`), `runWorkerFirst: ['/api/*']`, and `notFoundHandling: 'single-page-application'`.
  - Unified edge security headers and Kokoro-compatible CSP (`packages/server/src/EdgeSecurity.ts`).
  - Root `alchemy.run.ts` stack (`dev:cf`, `plan:dev`, `deploy:dev`, `plan:prod`, `deploy:prod`).
  - Real `workerd` native acceptance test (`packages/server/test/Runtime.native.test.ts` via `@alchemy.run/test/Bun`) and `TranslateWorker` Rolldown bundle budgets (`tools/bundle-check.ts`).
- **Verification**: Full `heavy --wait bun run check` gate (static checks, build, client + Worker bundle budgets, Story/Scene/Play/protocol/server unit tests, and real `workerd` native acceptance test) green with zero suppression debt.

## Next

- Optional: first live deploy (`bun run deploy:dev`), voice input (speech-to-text), or persisted trip phrasebook.
