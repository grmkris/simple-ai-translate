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

## Frontend: 100% Local-First Pocket Interpreter (Native Effect UI + `@effect/ui-kit` + Tailwind CSS v4)

- **Four-Tier Local Translation Engine (`apps/web/src/chat/ChatClient.ts`, `BrowserTranslatorApi.ts`, `FastTranslateClient.ts`, `fastTranslate.worker.ts`, `PromptApi.ts`, `LocalLlmClient.ts`, `localLlm.worker.ts`)**:
  - **Zero cloud AI calls, zero server secrets** — every translation and situational draft executes directly on the user's device:
    1. **Chrome Built-in `Translator` API (`BrowserTranslatorApi.ts`)**: instant sub-100 ms fast-path for direct mic translation (`intent: 'translate'`) when supported by the browser.
    2. **Fast Offline Translator (`fastTranslate.worker.ts`, `FastTranslateClient.ts`)**: lightweight `Xenova/opus-mt-en-mul` / `Xenova/opus-mt-mul-en` (`q8`, ~106 MB per direction) covering 29 languages (including Slovenian, Spanish, Chinese, Japanese, German, French, Greek, etc.) in ~100 ms on mobile CPU, cached in `transformers-cache`.
    3. **Chrome Built-in `LanguageModel` / Gemini Nano (`PromptApi.ts`)**: zero-download on-device LLM with primed sessions per language pair (`clone()` + `append()`) and multimodal image support when available.
    4. **Optional Smart Drafting AI (`localLlm.worker.ts`, `LocalLlmClient.ts`)**: dedicated lazy Web Worker running `onnx-community/Qwen3-0.6B-ONNX` (`q4f16` WebGPU ~543 MB / `int8` WASM ~589 MB via `@huggingface/transformers`, `/no_think` + `<think>` stripper, streaming via `TextStreamer`) for slide-up situational drafting and tone rewrites.
- **QR-Code Local Wi-Fi WebRTC Peer-to-Peer Share (`apps/web/src/share/WebRtcShare.ts`, `ModelPacker.ts`, `NearbySheetView.ts`, `packages/server/src/ShareRoom.ts`)**:
  - Streams cached offline models (`Fast Translator`, `Whisper Base`, `Voices`, `Qwen3 AI`) and arbitrary photos/files directly device-to-device over local LAN/hotspot WebRTC `RTCDataChannel` (`64 KB` chunks with `bufferedAmountLowThreshold` flow control) using an ephemeral Cloudflare Durable Object (`ShareRoom`, 5-minute TTL) strictly for SDP/ICE signaling — zero file bytes touch the server.
  - Scanning the QR code (`uqr` SVG) opens `/?share=XXXXXX` directly into `Settings -> Nearby` Receive mode, auto-installs received models into `CacheStorage`/OPFS, and lets you save or translate received photos immediately.
  - Shared `buildTranslatorSystemPrompt`, `parseMultiTranslations`, and `localVoicePackOf` live in `packages/protocol` so all local engines stream identically (direct natural translation only, `~~~` phonetic reading guide for non-Latin scripts only, `---` concise note only when requested or for photos, and inline `~~~`/`---` sanitizer).
- **Mobile-Safe Shell, Auto-Scroll, IndexedDB Persistence & Offline-First PWA (`apps/web/src/App.ts`, `AppShellView.ts`, `AppViews.ts`, `ComposerView.ts`, `storage/HistoryStore.ts`, `ModelsSheetView.ts`, `OptionsSheetView.ts`, `public/sw.js`, `public/manifest.webmanifest`)**:
  - Pinned `fixed inset-0` single-column grid shell (`grid-cols-[minmax(0,1fr)]`) with zero `mask-image` or parent `DrawerProvider` transforms on `<main>`, eliminating mobile WebKit scroll-freeze bugs while keeping native top-layer `@effect/ui-kit` `Drawer` sheets (`modal: 'trap-focus'`).
  - `StickToBottom` (`Mount.make` with `changes` stream) on `<main>` automatically scrolls smoothly to the latest message on send and while streaming, while yielding whenever the user scrolls up (`> 80px` from bottom).
  - Installable standalone PWA (`manifest.webmanifest`, SVG + 192/512 PNG icons, offline-first `/sw.js` caching app shell and `/assets/*` while bypassing `/api/*`).
  - **IndexedDB Session Store (`storage/HistoryStore.ts`)**: persists completed translations (up to 80 messages), language pair, extra target languages, auto-speak, and voice auto-send in browser IndexedDB (`pocket-translate` v1) across refreshes with schema-validated decode and graceful SSR/test fallback.
  - **Single-Row Multi-Mic Gesture Dock & On-Demand Keyboard (`ComposerView.ts`, `LanguagePickerSheetView.ts`)**: compact monochrome Liquid Glass pill dock (`[ ● English ] [ ● Spanish ] [ + ] [ ⌨ ]`) with color-coded language dots (`cobalt`, `emerald`, `amber`, `rose`). Hold any mic for direct translation into every other active mic on the dock; hold & slide up (`↑`) to draft natural phrasing for a situation (`intent: 'draft'`, with quiet `Literal` flip); hold & slide left (`←`) to cancel. Tapping `+` opens the auto-focused searchable `Languages` sheet to toggle up to 4 live mics; tapping `⌨` (or pressing `K`) opens and auto-focuses the on-demand text/photo composer (`intent: 'auto'`).
  - **Offline Models Drawer (`ModelsSheetView.ts`)**: inspects browser OPFS + Cache API without spawning workers on boot, displays `Qwen3 0.6B (Offline LLM)` (~450 MB) and `Whisper Base (Multilingual)` (~75 MB) with live `%` download progress bars alongside active voice packs across 31 supported languages (26 local neural TTS: `Kokoro-82M` for English + 25 Piper ONNX voices).
- **Cross-Device In-Browser Speech-to-Text (`apps/web/src/voice/pcmCapture.ts`, `whisper.worker.ts`, `webSpeech.ts`, `SpeechInput.ts`, `voiceGesture.ts`)**:
  - **Raw 16 kHz PCM Capture (`pcmCapture.ts`)**: captures raw Float32 PCM directly from `AudioContext` via inline-Blob `AudioWorkletNode` (with `ScriptProcessorNode` fallback and linear resampling), avoiding broken `MediaRecorder` `audio/mp4` chunk decoding on iOS Safari and iOS Home Screen PWAs.
  - Priority 1: Local **Whisper Base Multilingual** (`onnx-community/whisper-base` via `@huggingface/transformers`, ~75 MB `q8` WASM / WebGPU, iOS RAM-safe, cached in `transformers-cache`) with live 1.5s preview passes on WebGPU and clean final pass on release for all 31 languages.
  - Priority 2: Hardened continuous Web Speech API (`webSpeech.ts`, `SpeechRecognition` / `webkitSpeechRecognition`) that accumulates committed segments and auto-restarts across early iOS silence `end` events while still holding the mic.
  - Priority 3: Chrome built-in `LanguageModel` audio input (`expectedInputs: [{ type: 'audio' }]`) fallback.
- **In-browser Text-to-Speech (`apps/web/src/tts/kokoro.worker.ts`, `piper.worker.ts`, `TtsService.ts`)**:
  - English: lazy `kokoro-js` (`onnx-community/Kokoro-82M-v1.0-ONNX`, WebGPU `fp32` / WASM `q8`).
  - 25 European & global languages via lazy **Piper ONNX** (`@mintplex-labs/piper-tts-web`, stored in OPFS, resetting singleton `TtsSession._instance` on voice switch).
  - Instant transparent fallback to device OS `speechSynthesis` whenever a local pack is not downloaded or unavailable (`hr`, `ja`, `ko`, `th`).
- **Testing pyramid**:
  1. `*.story.test.ts` (`Story.make`): pure state-machine transitions and issued Commands (boot inventory, downloading/removing Qwen3, Piper & Whisper packs with live `%` progress, multi-mic gestures, auto-speak).
  2. `*.scene.test.ts` (`HtmlScene.make` + `HtmlLocator`): `StickToBottom` mount, single-row multi-mic dock, Offline Models sheet (`Qwen3 0.6B` + `Whisper Base` + Piper), translation cards, `Show big` modal, and Speak state.
  3. `*.play.test.ts` (`HtmlPlay.make` + `TestHost`): end-to-end offline model download, Whisper hold-to-talk, streaming, Piper playback, and IndexedDB persistence across reload.
  4. `HybridTransport.test.ts`: local-only 3-tier transport (`BrowserTranslatorApi` -> `PromptApi` -> `LocalLlmClient`) and response parser.

## Edge & Static Hosting: Alchemy v2 + Cloudflare Workers + Effect 4

- **Single-origin Cloudflare Worker (`packages/server/src/Worker.ts`)**:
  - Effect-native Alchemy v2 Worker (`TranslateWorker`) composed with `Cloudflare.Telemetry({ headSamplingRate: 1 })`, `Logger.consoleStructured`, `compatibility: { date: '2026-11-27' }`, and automatic `t.kris.gg` (`zoneName: 'kris.gg'`) custom domain attachment on the `prod` stage.
  - Zero server secrets and zero external AI proxy endpoints — serves `apps/web/dist` directly from Cloudflare's Static Assets layer with `runWorkerFirst: ['/api/*']`, `notFoundHandling: 'single-page-application'`, and `GET /api/health` (`{ ok: true, service: 'simple-ai-translate', mode: 'local-only' }`).
- **Edge Security (`packages/server/src/EdgeSecurity.ts`)**:
  - Single source of truth generating API response headers and Static Assets `_headers` (immutable caching for `/assets/*`, `camera=(self)` + `microphone=(self)`, and document CSP permitting `'wasm-unsafe-eval'`, `blob:`, `data:`, Hugging Face, jsDelivr, and cdnjs hosts for Qwen3, Kokoro, Piper, and Whisper ONNX/WASM).
- **Infrastructure (`alchemy.run.ts`)** & **Native `workerd` tests (`packages/server/test/Runtime.native.test.ts`)**:
  - Declares the `SimpleAiTranslate` Alchemy Stack (`dev:cf`, `plan:dev`, `deploy:dev`, `plan:prod`, `deploy:prod`) with isolated Cloudflare state (`simple-ai-translate-state`) and verifies the built static assets + `/api/health` + security headers in real `workerd`.
