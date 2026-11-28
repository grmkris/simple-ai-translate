# Status (`simple-ai-translate`)

## Current milestone: Task 0.6 (100% Local-First Offline AI, Mobile Scroll Fix + Auto-Scroll, Cross-Device iOS/Mobile STT)

Complete and verified:

- **Setup 0.1** (`c087eae`): Bun 1.4.4 + Effect 4.1.5 + Effect UI (`87a704b`) + Vite 8 + Vitest 5 + `@effect/tsgo` (`tsrs`) + type-aware `oxlint` (`tsrs-lint`) + `repoagents` + parallel SHA-pinned GitHub Actions CI.
- **Multimodal translation + Kokoro TTS** (`e6e98ad`) & **Native `@effect/ui-kit` migration** (`a1c1cb3`).
- **Alchemy v2 + Cloudflare Workers deployment** (`64edaaa`, `1c10e43`): Single-origin Effect-native `TranslateWorker` with Static Assets, unified `EdgeSecurity` headers/CSP, isolated Cloudflare state (`simple-ai-translate-state`), `TranslateWorker` Rolldown budgets, and real `workerd` native acceptance test.
- **Tailwind CSS v4 migration** (`135f7ba`): Semantic `oklch()` `light-dark()` tokens in `apps/web/src/app.css`, shared recipes in `apps/web/src/ui.ts`, and direct `.class(...)` / `data-[checked]:*` styling on `@effect/ui` + `@effect/ui-kit` primitives.
- **31 Languages + 26 Offline Neural Voices + Offline-First PWA**:
  - `Kokoro-82M` (English) + 25 Piper ONNX voices (including Slovenian `sl_SI-artur-medium`, Spanish `es_ES-davefx-medium`, Chinese `zh_CN-huayan-medium`, Czech, Slovak, Hungarian, Romanian, Swedish, Danish, Finnish, Catalan, Norwegian, Icelandic, Serbian, Ukrainian, Russian) stored in OPFS.
  - Installable standalone PWA (`manifest.webmanifest`, SVG + 192/512 PNG icons, `/sw.js`) and IndexedDB persistence (`pocket-translate` v1) across reloads.
- **Unified Single-Row Multi-Mic Gesture Dock + On-Demand Keyboard + Situational Drafting** (`55babaa`):
  - Compact single-row Liquid Glass multi-mic dock (`[ ● English ] [ ● Spanish ] [ + ] [ ⌨ ]`) expanding to up to 4 live mics via auto-focused searchable `Languages` sheet (`+`), hold to translate directly, hold & slide up (`↑`) to draft natural phrasing (`intent: 'draft'` with 1-tap `Literal` flip), hold & slide left (`←`) to cancel, and on-demand keyboard composer (`⌨` or `K`).
- **Mobile Scroll-Freeze Fix + Stick-to-Bottom Auto-Scroll**:
  - Removed `.scroll-fade` (`mask-image`) from `<main>` and dropped the `DrawerProvider` transform wrapper around `<main>`, pinning `#root` to `fixed inset-0` so mobile WebKit/Safari scroll never freezes after opening sheets or streaming.
  - Added `StickToBottom` (`Mount.make` with `changes` stream) on `<main>` so new turns and streaming deltas automatically scroll smoothly to the bottom while respecting manual scroll-up (`> 80px`).
- **100% Local-First Architecture (Removed Alibaba Cloud Proxy & Secrets)**:
  - Removed `AlibabaClient.ts`, `TranslatorAgent.ts`, `/api/chat/stream`, `ALIBABA_TOKEN_PLAN_*` secrets, and `Cloud deep` UI routing. `TranslateWorker` is now a pure static PWA edge host + `/api/health` (`mode: 'local-only'`).
  - Added universal in-browser **Qwen3-0.6B-ONNX** (`apps/web/src/chat/localLlm.worker.ts`, `LocalLlmClient.ts`) via `@huggingface/transformers` (`q4f16` WebGPU / `q4` WASM, `enable_thinking: false` + `<think>` stripper, streaming via `TextStreamer`) alongside Chrome's built-in `Translator` API and `LanguageModel` API. Downloadable on-demand in `Settings -> Offline models` (with live `%` progress bar) or directly from an error card via 1-tap `Download offline translator (~450 MB)`.
- **Cross-Device Smooth Speech-to-Text (`pcmCapture.ts`, `whisper.worker.ts`, `webSpeech.ts`, `SpeechInput.ts`)**:
  - Replaced `MediaRecorder` chunk decoding (which breaks on iOS Safari/PWA `audio/mp4`) with raw 16 kHz Float32 PCM capture via inline-Blob `AudioWorkletNode` + `ScriptProcessorNode` fallback (`pcmCapture.ts`).
  - Upgraded offline STT worker to lightweight **`onnx-community/whisper-base`** (~75 MB `q8`, iOS RAM-safe, all 31 languages) with live `%` download progress bar and WebGPU-gated mid-hold previews.
  - Hardened Web Speech API (`webSpeech.ts`) to accumulate committed transcript segments and auto-restart across early iOS silence `end` events while still holding the mic.
- **Fast Offline Translator (~106 MB) + Transformers.js v4.3.2**:
  - Added lightweight `Xenova/opus-mt-en-mul` / `Xenova/opus-mt-mul-en` (`q8`, ~106 MB) covering 29 languages for fast direct translation on mobile CPU, keeping heavy LLMs optional and fixing Qwen3 WASM `dtype` (`int8` ~589 MB instead of `q4` 876 MB).
  - Upgraded `@huggingface/transformers` to `4.3.2` (unlocking Transformers.js v4 / Gemma 4 / WebGPU improvements) and omitted unreachable bundled `ort-wasm-simd-threaded*.wasm` fallback copies from `apps/web/dist/assets/` (saving ~62 MB of dead Cloudflare Static Assets; ONNX Runtime WASM loads from CDN and caches in `transformers-cache`).
- **Multi-Model Local AI Catalog (`LocalLlmCatalog.ts` + `localLlm.worker.ts` + `ModelsSheetView.ts`)**:
  - Added selectable Google Gemma & Qwen3 local AI models (`Gemma 3 270M` ~275 MB Lite, `Qwen3 0.6B` ~550 MB Balanced, `Gemma 3 1B` ~765 MB Quality, and multimodal `Gemma 4 E2B` ~3.2 GB Desktop WebGPU with offline text + photo translation via `AutoProcessor` + `AutoModelForImageTextToText`), persisted in IndexedDB and switchable with 1 tap in `Settings -> Models`.
- **Full-Screen Animated First-Run Onboarding (`OnboardingView.ts`)**:
  - Full-screen, non-skippable 2-step setup (hiding header settings and bottom mic dock until a model is ready): (1) minimal animated brand mark + additive language picker (`Your offline travel helper.`) and (2) compact grouped model picker (`Fast Translator 106 MB`, `Gemma 3 270M 275 MB`, `Qwen3 0.6B 550 MB`, or `Chrome built-in AI 0 MB`) with GPU-composited `scaleX` progress fill, live `MB / speed / ETA` telemetry, OPFS-backed 4-way parallel resumable Range downloads (`resumableFetch.ts`), and auto-entry into the app once downloaded.
- **Verification & Live Deploy**: Full `heavy --wait bun run check` gate + Playwright mobile (`390×844`) & desktop (`1280×800`) verification + live Cloudflare Workers `dev` and `prod` (`https://t.kris.gg`) deploys.

## Next

- Future milestone: Optional BYOK OpenAI-compatible endpoint & API key configuration in `Settings`.
