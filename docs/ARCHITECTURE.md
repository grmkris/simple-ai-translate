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

## Frontend: Pocket Interpreter (Native Effect UI + `@effect/ui-kit` + Tailwind CSS v4)

- **Local-First AI + Cloud Backup (`apps/web/src/chat/PromptApi.ts`, `ChatClient.ts`)**:
  - Uses Chrome's built-in on-device Prompt API (`LanguageModel` / Gemini Nano) first — zero extra JS bundle download, primed sessions per language pair (`clone()` + `append()`), and multimodal image probing when supported.
  - When `LanguageModel` is unavailable, downloading, or fails for a request (or when the user selects `Cloud deep`), `makeHybridTransport` falls back automatically to `/api/chat/stream` (Alibaba Token Plan `qwen3.8-flash` / `qwen4-max`).
  - Shared `buildTranslatorSystemPrompt`, `parseMultiTranslations`, and `localVoicePackOf` live in `packages/protocol` so on-device and cloud outputs stream identically (direct natural translation only, `~~~` phonetic reading guide for non-Latin scripts only, `---` concise note only when requested or for photos, and inline `~~~`/`---` sanitizer for on-device Gemini Nano quirks).
- **Thumb-Zone Pocket Interpreter UI, IndexedDB Persistence & Offline-First PWA (`apps/web/src/App.ts`, `AppViews.ts`, `ComposerView.ts`, `storage/HistoryStore.ts`, `ModelsSheetView.ts`, `OptionsSheetView.ts`, `public/sw.js`, `public/manifest.webmanifest`)**:
  - Installable standalone PWA (`manifest.webmanifest`, SVG + 192/512 PNG icons, offline-first `/sw.js` caching app shell and `/assets/*` while bypassing `/api/*`).
  - **IndexedDB Session Store (`storage/HistoryStore.ts`)**: persists completed translations (up to 80 messages), language pair, extra target languages, routing mode, auto-speak, and voice auto-send in browser IndexedDB (`pocket-translate` v1) across refreshes with schema-validated decode and graceful SSR/test fallback.
  - Ultra-calm top strip with a single icon-only `Settings` button (with a subtle indicator dot when offline packs or custom options are active) and `Clear` when messages exist — zero AI/engine status badge clutter.
  - **Single-Row Multi-Mic Gesture Dock & On-Demand Keyboard (`ComposerView.ts`, `LanguagePickerSheetView.ts`)**: compact monochrome Liquid Glass pill dock (`[ ● English ] [ ● Spanish ] [ + ] [ ⌨ ]`) with color-coded language dots (`cobalt`, `emerald`, `amber`, `rose`). Hold any mic for direct literal translation (using Chrome built-in `Translator` API fast-path in `BrowserTranslatorApi.ts` -> Gemini Nano -> cloud backup) into every other active mic on the dock; hold & slide up (`↑`) to draft natural phrasing for a situation (`intent: 'draft'`, with quiet `Literal` flip); hold & slide left (`←`) to cancel. Tapping `+` opens the auto-focused searchable `Languages` sheet (native `@effect/ui-kit` `Drawer` with `modal: 'trap-focus'`) to toggle up to 4 live mics; tapping `⌨` (or pressing `K`) opens and auto-focuses the on-demand text/photo composer (`intent: 'auto'`). Extra options (`Cloud deep`, `Auto-speak`, `Auto-send voice`) live inside `Settings` and appear as dismissible chips only when active.
  - **Offline Models Drawer (`ModelsSheetView.ts`)**: inspects browser OPFS + Cache API without spawning workers on boot, displays active voice packs across 31 supported languages (26 local neural TTS: `Kokoro-82M` for English + 25 Piper ONNX voices covering Slovenian `sl_SI-artur-medium`, Chinese `zh_CN-huayan-medium`, Spanish `es_ES-davefx-medium`, Czech, Slovak, Hungarian, Romanian, Swedish, Danish, Finnish, Catalan, Norwegian, Icelandic, Serbian, Ukrainian, Russian, and more), `Whisper Small (Multilingual)` offline STT, and `Download all` one-tap pre-download.
- **In-browser Speech-to-Text (`apps/web/src/voice/whisper.worker.ts`, `SpeechInput.ts`, `voiceGesture.ts`)**:
  - Live interim streaming (`interimStream` -> `Subscription` -> `liveTranscript`) plus slide-while-holding gestures (`windowPointerMoveStream`: default auto-send on release, slide left to put in box / toggle, slide up to cancel).
  - Priority 1: Local **Whisper Small Multilingual** (`onnx-community/whisper-small` via `@huggingface/transformers`, WebGPU `fp32/q4` with WASM `q8` fallback, cached in `transformers-cache`) with live 1.5s preview passes while holding and a clean final pass on release for all 31 languages including Slovenian (`slovenian`), Chinese, Spanish, and English.
  - Priority 2: Continuous Web Speech API (`SpeechRecognition` with exact BCP-47 like `sl-SI`, `zh-CN`, `es-ES`, `en-US` and instant `interimResults` streaming).
  - Priority 3: Chrome built-in `LanguageModel` audio input (`expectedInputs: [{ type: 'audio' }]`) fallback when `SpeechRecognition` is unavailable.
- **In-browser Text-to-Speech (`apps/web/src/tts/kokoro.worker.ts`, `piper.worker.ts`, `TtsService.ts`)**:
  - English: lazy `kokoro-js` (`onnx-community/Kokoro-82M-v1.0-ONNX`, WebGPU `fp32` / WASM `q8`).
  - 25 European & global languages via lazy **Piper ONNX** (`@mintplex-labs/piper-tts-web`, stored in OPFS, resetting singleton `TtsSession._instance` on voice switch).
  - Instant transparent fallback to device OS `speechSynthesis` whenever a local pack is not downloaded or unavailable (`hr`, `ja`, `ko`, `th`).
- **Testing pyramid**:
  1. `*.story.test.ts` (`Story.make`): pure state-machine transitions and issued Commands (boot inventory, downloading/removing Piper & Whisper packs, hold-to-talk, auto-speak).
  2. `*.scene.test.ts` (`HtmlScene.make` + `HtmlLocator`): bottom language dock, Offline Models sheet with Piper Artur + Whisper, translation cards, `Show big` modal, and Speak state.
  3. `*.play.test.ts` (`HtmlPlay.make` + `TestHost`): end-to-end inventory check, downloading Spanish Piper voice, Whisper hold-to-talk, streaming, and Piper playback.
  4. `HybridTransport.test.ts`: local-first Chrome Prompt API streaming, zero-cloud-call verification, and automatic Alibaba cloud backup fallback.

## Edge & Backend: Alchemy v2 + Cloudflare Workers + Effect 4

- **Single-origin Cloudflare Worker (`packages/server/src/Worker.ts`)**:
  - Effect-native Alchemy v2 Worker (`TranslateWorker`) composed with `Cloudflare.Telemetry({ headSamplingRate: 1 })`, `Logger.consoleStructured`, `compatibility: { date: '2026-11-27' }`, and automatic `t.kris.gg` (`zoneName: 'kris.gg'`) custom domain attachment on the `prod` stage.
  - Serves `apps/web/dist` directly from Cloudflare's Static Assets layer with `runWorkerFirst: ['/api/*']` and `notFoundHandling: 'single-page-application'`.
  - Streams `POST /api/chat/stream` via `HttpServerResponse.stream` directly from `TranslatorAgent` -> `AlibabaClient` (Alibaba Token Plan `qwen3.8-flash` / `qwen4-max`) with zero buffering and zero `Effect.run*` calls.
- **Edge Security (`packages/server/src/EdgeSecurity.ts`)**:
  - Single source of truth generating API response headers and Static Assets `_headers` (immutable caching for `/assets/*`, `camera=(self)` + `microphone=(self)`, and document CSP permitting `'wasm-unsafe-eval'`, `blob:`, `data:`, Hugging Face, jsDelivr, and cdnjs hosts for Kokoro, Piper, and Whisper ONNX/WASM).
- **Infrastructure (`alchemy.run.ts`)** & **Native `workerd` tests (`packages/server/test/Runtime.native.test.ts`)**:
  - Declares the `SimpleAiTranslate` Alchemy Stack (`dev:cf`, `plan:dev`, `deploy:dev`, `plan:prod`, `deploy:prod`) with isolated Cloudflare state (`simple-ai-translate-state`) and verifies the built static assets + Worker streaming SSE in real `workerd`.
