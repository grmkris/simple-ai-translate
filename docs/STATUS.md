# Status (`simple-ai-translate`)

## Current milestone: Minimal 100% Offline Opus-MT Pocket Translator

Complete and verified:

- **Core Stack & Edge Host**: Bun 1.4.4 + Effect 4.1.5 + Effect UI (`87a704b`) + Tailwind CSS v4 (`oklch()` semantic tokens) + Vite 8 + Alchemy v2 single-origin Cloudflare Worker (`TranslateWorker` serving Static Assets + `/api/health`).
- **Lean 2-Worker Offline Architecture**:
  - **Translation (`fastTranslate.worker.ts` + `FastTranslateClient.ts`)**: Two-way `Xenova/opus-mt-en-mul` + `Xenova/opus-mt-mul-en` (`q8`, ~225 MB total) via `AutoTokenizer` + `AutoModelForSeq2SeqLM` with explicit prepended language token IDs covering all 29 supported languages locally on CPU/WASM.
  - **Voice Input (`whisper.worker.ts` + `pcmCapture.ts` + `webSpeech.ts`)**: Optional `onnx-community/whisper-base` (~78 MB `q8`) via 16 kHz `AudioWorkletNode` PCM capture for deterministic airplane-mode STT, with Safari-hardened `webkitSpeechRecognition` fallback.
  - **Speech Output (`TtsService.ts`)**: Zero-download native OS `speechSynthesis` voices (removed `kokoro-js` and `@mintplex-labs/piper-tts-web` workers).
- **Resumable Mobile Downloads (`resumableFetch.ts` + `webgpu.ts`)**:
  - 3-way parallel 2 MB `Range: bytes=` chunk fetcher persisted in Cache Storage (`model-partials-v1`) with Safari cross-origin `302` redirect recovery (`credentials: 'omit'`), monotonic byte progress (`MB / total · speed · ETA`), explicit completion markers (`model-ready.local`), and automatic onboarding `Resume · X MB saved` detection.
- **Mobile-First UX**:
  - Full-screen 2-step non-skippable onboarding (additive language list + single-card offline translator download), single-row multi-mic dock (up to 4 languages), hybrid tap-to-toggle + hold-to-talk voice button (slide left to cancel), on-demand keyboard (`K`), full-screen "Show" card, and IndexedDB history persistence.
- **Verification & Live Deploy**: Full `heavy --wait bun run check` gate (static + bundle + unit + real `workerd` native acceptance test) + live Cloudflare Workers `dev` and `prod` (`https://t.kris.gg`).
