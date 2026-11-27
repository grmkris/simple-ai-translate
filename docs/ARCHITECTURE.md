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

## Frontend: Pocket Interpreter (Native Effect UI + `@effect/ui-kit` + `zyzz`)

- **Local-First AI + Cloud Backup (`apps/web/src/chat/PromptApi.ts`, `ChatClient.ts`)**:
  - Uses Chrome's built-in on-device Prompt API (`LanguageModel` / Gemini Nano) first — zero extra JS bundle download, primed sessions per language pair (`clone()` + `append()`), and multimodal image probing when supported.
  - When `LanguageModel` is unavailable, downloading, or fails for a request (or when the user selects `Cloud deep`), `makeHybridTransport` falls back automatically to `/api/chat/stream` (Alibaba Token Plan `qwen3.8-flash` / `qwen4-max`).
  - Shared `buildTranslatorSystemPrompt` and `parseTranslationParts` live in `packages/protocol` so on-device and cloud outputs stream identically (`primary` translation, `~~~` phonetic reading guide, `---` concise note, and trailing `lang:<code>` detection for accurate bidirectional TTS).
- **Pocket-Interpreter UI (`apps/web/src/App.ts`, `AppViews.ts`, `ComposerView.ts`)**:
  - Minimal language-pair pill (`Your language ⇄ Destination language`) + `+ Multi-lang` selector (translate into up to 3 languages in a single streaming pass with per-language `Speak`, `Show big`, `Copy`, and phonetic reading) + honest engine status chip (`On-device AI` / `Enable on-device AI` / `Cloud backup`) + native `@effect/ui-kit` `Switch` (Auto-speak).
  - Bilingual/multi-language transcript cards with hero display translation, monospace phonetic pronunciation strip, cultural/menu note, `Speak`, `Show big` full-screen flashcard modal (`Escape` to close), `Copy`, and one-tap refine chips (`More polite`, `Shorter`, `Word breakdown`).
  - Thumb-zone interpreter dock with camera/photo picker, WeChat/DeepSeek-style **Hold to talk** voice-to-text (`SpeechInput`: records via `MediaRecorder` and transcribes locally on-device with Chrome Prompt API `expectedInputs: [{ type: 'audio' }]` when available, falling back to continuous Web Speech API, releasing anywhere via `HtmlSubscription.onDocument('pointerup' | 'pointercancel')`), text composer, and native `@effect/ui-kit` `RadioGroup` (`Local first` vs `Cloud deep`).
- **In-browser TTS (`apps/web/src/tts/kokoro.worker.ts`, `TtsService.ts`)**:
  - Lazy-loaded `kokoro-js` (`onnx-community/Kokoro-82M-v1.0-ONNX`) in a dedicated Web Worker (auto-selecting WebGPU `fp32` or WASM `q8`), isolated from the initial client bundle, with transparent browser `speechSynthesis` BCP-47 fallback for non-Kokoro languages.
- **Testing pyramid**:
  1. `*.story.test.ts` (`Story.make`): pure state-machine transitions and issued Commands (boot checks, local priming, voice dictation, auto-speak).
  2. `*.scene.test.ts` (`HtmlScene.make` + `HtmlLocator`): translation card anatomy, pronunciation strip, `Show big` modal, and Speak state.
  3. `*.play.test.ts` (`HtmlPlay.make` + `TestHost`): end-to-end voice dictation, native `role="radio"` / `role="switch"` controls, streaming, and Kokoro playback.
  4. `HybridTransport.test.ts`: local-first Chrome Prompt API streaming, zero-cloud-call verification, and automatic Alibaba cloud backup fallback.

## Edge & Backend: Alchemy v2 + Cloudflare Workers + Effect 4

- **Single-origin Cloudflare Worker (`packages/server/src/Worker.ts`)**:
  - Effect-native Alchemy v2 Worker (`TranslateWorker`) composed with `Cloudflare.Telemetry({ headSamplingRate: 1 })`, `Logger.consoleStructured`, and `compatibility: { date: '2026-11-27' }`.
  - Serves `apps/web/dist` directly from Cloudflare's Static Assets layer (zero Worker CPU cost for HTML/JS/CSS) with `runWorkerFirst: ['/api/*']` and `notFoundHandling: 'single-page-application'`.
  - Streams `POST /api/chat/stream` via `HttpServerResponse.stream` directly from `TranslatorAgent` -> `AlibabaClient` (Alibaba Token Plan `qwen3.8-flash` / `qwen4-max`) with zero buffering and zero `Effect.run*` calls.
- **Edge Security (`packages/server/src/EdgeSecurity.ts`)**:
  - Single source of truth generating API response headers and Static Assets `_headers` (immutable caching for `/assets/*`, `camera=(self)` + `microphone=(self)`, and document CSP permitting `'wasm-unsafe-eval'`, `blob:`, `data:`, and Hugging Face Kokoro weight hosts).
- **Infrastructure (`alchemy.run.ts`)** & **Native `workerd` tests (`packages/server/test/Runtime.native.test.ts`)**:
  - Declares the `SimpleAiTranslate` Alchemy Stack (`dev:cf`, `plan:dev`, `deploy:dev`, `plan:prod`, `deploy:prod`) and verifies the built static assets + Worker streaming SSE in real `workerd`.
