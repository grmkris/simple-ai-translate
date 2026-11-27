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
  - Shared `buildTranslatorSystemPrompt`, `parseMultiTranslations`, and `localVoicePackOf` live in `packages/protocol` so on-device and cloud outputs stream identically (`primary` translation, `~~~` phonetic reading guide, `---` concise note, and trailing `lang:<code>` detection).
- **Thumb-Zone Pocket Interpreter UI (`apps/web/src/App.ts`, `AppViews.ts`, `ComposerView.ts`, `ModelsSheetView.ts`)**:
  - Minimal top strip with `Offline models` status pill (live count of loaded active packs), optional `On-device AI` / `Enable local AI` badge, and `Clear`.
  - **Bottom-docked Language Bar** directly above the composer in the mobile thumb zone (`Your language ⇄ Destination language`) with per-language loaded status dots, `+ Language` multi-language selector (up to 3 simultaneous target languages), and quick target-voice status trigger (`Slovenian: Loaded` / `Not loaded`).
  - **Offline Models Drawer (`ModelsSheetView.ts`)**: inspects browser OPFS + Cache API without spawning workers on boot, displays active voice packs (`Piper Artur (CLARIN.SI)` for Slovenian, `Kokoro-82M` for English, `Piper DaveFX` for Spanish, `Piper Huayan` for Chinese, plus 10 more Piper voices), `Whisper Small (Multilingual)` offline STT, and `Download all` one-tap pre-download.
  - Two-row WeChat/DeepSeek-style composer (`textarea` on top; camera picker, **Hold to talk**, and send button below) + `Local first | Cloud deep` (`RadioGroup`) and `Auto-speak` (`Switch`).
- **In-browser Speech-to-Text (`apps/web/src/voice/whisper.worker.ts`, `SpeechInput.ts`)**:
  - Priority 1: Local **Whisper Small Multilingual** (`onnx-community/whisper-small` via `@huggingface/transformers`, WebGPU `fp32/q4` with WASM `q8` fallback, cached in `transformers-cache`) decoding `MediaRecorder` audio to 16 kHz mono PCM for all 18 languages including Slovenian, Chinese, Spanish, and English.
  - Priority 2: Chrome built-in `LanguageModel` audio input (`expectedInputs: [{ type: 'audio' }]`).
  - Priority 3: Continuous Web Speech API (`SpeechRecognition`).
- **In-browser Text-to-Speech (`apps/web/src/tts/kokoro.worker.ts`, `piper.worker.ts`, `TtsService.ts`)**:
  - English: lazy `kokoro-js` (`onnx-community/Kokoro-82M-v1.0-ONNX`, WebGPU `fp32` / WASM `q8`).
  - Slovenian (`sl_SI-artur-medium`, CLARIN.SI), Spanish (`es_ES-davefx-medium`), Chinese (`zh_CN-huayan-medium`), French, German, Italian, Portuguese, Dutch, Polish, Greek, Turkish, Arabic, Vietnamese: lazy **Piper ONNX** (`@mintplex-labs/piper-tts-web`, stored in OPFS).
  - Instant transparent fallback to device OS `speechSynthesis` whenever a local pack is not downloaded or unavailable (`ja`, `ko`, `hr`, `th`).
- **Testing pyramid**:
  1. `*.story.test.ts` (`Story.make`): pure state-machine transitions and issued Commands (boot inventory, downloading/removing Piper & Whisper packs, hold-to-talk, auto-speak).
  2. `*.scene.test.ts` (`HtmlScene.make` + `HtmlLocator`): bottom language dock, Offline Models sheet with Piper Artur + Whisper, translation cards, `Show big` modal, and Speak state.
  3. `*.play.test.ts` (`HtmlPlay.make` + `TestHost`): end-to-end inventory check, downloading Spanish Piper voice, Whisper hold-to-talk, streaming, and Piper playback.
  4. `HybridTransport.test.ts`: local-first Chrome Prompt API streaming, zero-cloud-call verification, and automatic Alibaba cloud backup fallback.

## Edge & Backend: Alchemy v2 + Cloudflare Workers + Effect 4

- **Single-origin Cloudflare Worker (`packages/server/src/Worker.ts`)**:
  - Effect-native Alchemy v2 Worker (`TranslateWorker`) composed with `Cloudflare.Telemetry({ headSamplingRate: 1 })`, `Logger.consoleStructured`, and `compatibility: { date: '2026-11-27' }`.
  - Serves `apps/web/dist` directly from Cloudflare's Static Assets layer with `runWorkerFirst: ['/api/*']` and `notFoundHandling: 'single-page-application'`.
  - Streams `POST /api/chat/stream` via `HttpServerResponse.stream` directly from `TranslatorAgent` -> `AlibabaClient` (Alibaba Token Plan `qwen3.8-flash` / `qwen4-max`) with zero buffering and zero `Effect.run*` calls.
- **Edge Security (`packages/server/src/EdgeSecurity.ts`)**:
  - Single source of truth generating API response headers and Static Assets `_headers` (immutable caching for `/assets/*`, `camera=(self)` + `microphone=(self)`, and document CSP permitting `'wasm-unsafe-eval'`, `blob:`, `data:`, Hugging Face, jsDelivr, and cdnjs hosts for Kokoro, Piper, and Whisper ONNX/WASM).
- **Infrastructure (`alchemy.run.ts`)** & **Native `workerd` tests (`packages/server/test/Runtime.native.test.ts`)**:
  - Declares the `SimpleAiTranslate` Alchemy Stack (`dev:cf`, `plan:dev`, `deploy:dev`, `plan:prod`, `deploy:prod`) with isolated Cloudflare state (`simple-ai-translate-state`) and verifies the built static assets + Worker streaming SSE in real `workerd`.
