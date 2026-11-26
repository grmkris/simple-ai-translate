# Status (`simple-ai-translate`)

## Current milestone: Task 0.2 (Multimodal Travel Translator Chat + Kokoro TTS + UI SDK)

Complete and verified:

- **Setup 0.1** (`c087eae`): Bun 1.4.4 + Effect 4.1.5 + Effect UI (`87a704b`) + `zyzz` + Vite 8 + Vitest 5 + `@effect/tsgo` (`tsrs`) + type-aware `oxlint` (`tsrs-lint`) + `repoagents` + parallel SHA-pinned GitHub Actions CI.
- **Multimodal translation protocol & backend** (`packages/protocol`, `packages/server`):
  - 18 travel languages with BCP-47 speech tags (`packages/protocol/src/Language.ts`), multimodal `ChatRequest` / `ImageAttachment` / `ChatStreamEvent` schemas (`packages/protocol/src/Chat.ts`).
  - Alibaba Token Plan client (`https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1`, `ALIBABA_TOKEN_PLAN_API_KEY`) supporting streaming SSE, multimodal `image_url` vision inputs, `qwen3.8-flash` (Instant mode, `enable_thinking: false`), and `qwen4-max` (Deep mode).
  - Bun HTTP API (`POST /api/chat/stream`, `GET /api/health`) proxied by Vite in dev (`bun run dev`).
- **Effect UI + UI SDK chat client (`apps/web`)**:
  - Experimental adoption of Vercel Labs UI SDK (`@ui-sdk/core` + `@ui-sdk/web`) via Effect UI `Html.customElement`: `<ui-switch>` for Auto-speak, `<ui-segmented-control>` for Instant/Deep mode, and `@ui-sdk/core` `announce` for accessible status announcements.
  - Multimodal chat composer: camera/photo picker (`<input type="file" accept="image/*">`), client-side image downscaling (1280px JPEG), streaming translation cards splitting primary speakable translation from cultural/pronunciation notes, one-tap Speak/Stop and Copy.
  - In-browser TTS (`apps/web/src/tts/kokoro.worker.ts` + `TtsService.ts`): lazy-loaded `kokoro-js` (`onnx-community/Kokoro-82M-v1.0-ONNX`) running in a dedicated Web Worker with WebGPU (`fp32`) auto-detection and WASM (`q8`) fallback, plus automatic browser `speechSynthesis` BCP-47 fallback for non-Kokoro languages.
- **Verification**: Full `heavy --wait bun run check` gate + Story, Scene, Play, protocol, and server tests green.

## Next

- Optional: live deployment via Alchemy v2 / Cloudflare Workers, voice input (speech-to-text), or persisted trip phrasebook.
