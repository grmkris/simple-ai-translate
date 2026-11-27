# Status (`simple-ai-translate`)

## Current milestone: Task 0.5 (Offline Piper TTS + Whisper Multilingual STT + Bottom Language Dock + Offline Models Sheet)

Complete and verified:

- **Setup 0.1** (`c087eae`): Bun 1.4.4 + Effect 4.1.5 + Effect UI (`87a704b`) + `zyzz` + Vite 8 + Vitest 5 + `@effect/tsgo` (`tsrs`) + type-aware `oxlint` (`tsrs-lint`) + `repoagents` + parallel SHA-pinned GitHub Actions CI.
- **Multimodal translation + Kokoro TTS** (`e6e98ad`) & **Native `@effect/ui-kit` migration** (`a1c1cb3`).
- **Alchemy v2 + Cloudflare Workers deployment** (`64edaaa`, `1c10e43`): Single-origin Effect-native `TranslateWorker` with Static Assets, unified `EdgeSecurity` headers/CSP, isolated Cloudflare state (`simple-ai-translate-state`), `TranslateWorker` Rolldown budgets, and real `workerd` native acceptance test.
- **Local-first browser LLM + Alibaba cloud backup + Multi-language + Hold-to-Talk** (`88dc7ed`, `6d5687e`, `113d132`): Chrome built-in `LanguageModel` with Alibaba Token Plan fallback, `===<code>` multi-language streaming, `oklch()` design tokens, unified `1.75px` SVG mask icons, and zero-overflow mobile layout.
- **Real Offline Browser Speech Models + Bottom-Docked Language Bar**:
  - **Piper ONNX TTS (`apps/web/src/tts/piper.worker.ts`)**: Slovenian `sl_SI-artur-medium` (CLARIN.SI, 63 MB), Spanish `es_ES-davefx-medium`, Chinese `zh_CN-huayan-medium`, plus 10 more Piper voices stored in browser OPFS via `@mintplex-labs/piper-tts-web`, alongside **Kokoro-82M** for English and transparent OS `speechSynthesis` fallback.
  - **Live Streaming Hold-to-Talk + Whisper Multilingual STT (`apps/web/src/voice/whisper.worker.ts`, `SpeechInput.ts`)**: live interim words stream directly into the composer while holding (`Hold · <Language>` / `Listening · <Language>`); prioritizes local `onnx-community/whisper-small` (WebGPU/WASM, 1.5s live previews + final pass for Slovenian, Chinese, Spanish, and all 18 languages) -> native `SpeechRecognition` (`sl-SI`, `zh-CN`, `es-ES`, `en-US` with instant interim results) -> Chrome `LanguageModel` audio fallback.
  - **Compact Bottom Language Dock + Progressive Disclosure (`ComposerView.ts`, `OptionsSheetView.ts`, `ModelsSheetView.ts`)**: slim `Your language ⇄ Destination language` pill directly above the composer with live per-language loaded dots; multi-language, `Local first | Cloud deep`, and `Auto-speak` tucked cleanly into the `Options` sheet and surfaced as dismissible chips only when activated; minimal top bar (`Models` status pill, `Options`, and `Clear`).
- **Tailwind CSS v4 migration** (`135f7ba`): Dropped `zyzz` in favor of Tailwind CSS v4 (`@tailwindcss/vite`) with semantic `oklch()` `light-dark()` tokens in `apps/web/src/app.css`, shared recipes in `apps/web/src/ui.ts`, and direct `.class(...)` / `data-[checked]:*` styling on `@effect/ui` + `@effect/ui-kit` primitives.
- **EU/European Local TTS Expansion + Clean Prompt/Parser + Offline PWA + WeChat Hold-to-Talk + Rich Attachments**:
  - Expanded to 31 supported languages with 26 local neural TTS voices (`Kokoro-82M` + 25 Piper ONNX voices including Slovenian, Chinese, Czech, Slovak, Hungarian, Romanian, Swedish, Danish, Finnish, Catalan, Norwegian, Icelandic, Serbian, Ukrainian, Russian; Croatian uses OS voice) and fixed `@mintplex-labs/piper-tts-web` singleton voice switching (`TtsSession._instance` reset).
  - Rewrote `Prompt.ts` + hardened `parseTranslationParts` (`Chat.ts`) to eliminate unsolicited AI explanations and strip inline Gemini Nano `~~~...~~~` / `--- ... ---` delimiters cleanly.
  - Added full offline-first PWA support (`manifest.webmanifest`, SVG + 192/512 PNG icons, `/sw.js` with `no-cache` headers in `EdgeSecurity.ts`).
  - Added default **Auto-send voice** on Hold-to-Talk release with live slide-while-holding gestures (`← Slide left` toggles put-in-box vs auto-send, `↑ Slide up` cancels, configurable in `Options`) and rich attachments (photos + `.txt`/`.md`/`.csv`/`.json`/`.srt` files, drag-and-drop onto composer, and clipboard image paste).
  - Combined top-left Offline + Settings into a single `Settings` button opening a unified tabbed sheet (`General` | `Offline models`) and replaced all native `<select>` dropdowns with a searchable 31-language picker sheet (`LanguagePickerSheetView.ts`) showing native scripts and offline voice indicators.
- **Verification & Live Deploy**: Full `heavy --wait bun run check` gate (static checks, build, client + Worker bundle budgets, Story/Scene/Play/HybridTransport/protocol/server tests, and real `workerd` native acceptance test) + Playwright mobile (`390×844`) and desktop (`1280×800`) screenshot verification + live Cloudflare Workers production deploy at `https://t.kris.gg` (`prod` stage) and `dev` stage preview.

## Next

- Optional: offline phrasebook history in IndexedDB or live download progress % bar inside the Offline models tab.
