# Status (`simple-ai-translate`)

## Current milestone: Task 0.4 (On-device Chrome Prompt API + Alibaba Backup + First-Principles Pocket Interpreter UI)

Complete and verified:

- **Setup 0.1** (`c087eae`): Bun 1.4.4 + Effect 4.1.5 + Effect UI (`87a704b`) + `zyzz` + Vite 8 + Vitest 5 + `@effect/tsgo` (`tsrs`) + type-aware `oxlint` (`tsrs-lint`) + `repoagents` + parallel SHA-pinned GitHub Actions CI.
- **Multimodal translation + Kokoro TTS** (`e6e98ad`) & **Native `@effect/ui-kit` migration** (`a1c1cb3`).
- **Alchemy v2 + Cloudflare Workers deployment** (`64edaaa`): Single-origin Effect-native `TranslateWorker` with Static Assets, unified `EdgeSecurity` headers/CSP, `alchemy.run.ts`, `TranslateWorker` Rolldown budgets, and real `workerd` native acceptance test.
- **Local-first browser LLM + Alibaba cloud backup**:
  - Chrome built-in on-device `LanguageModel` Prompt API (`apps/web/src/chat/PromptApi.ts`) with language-pair session priming (`clone()` + `append()`), one-tap model download (`Enable on-device AI`), and multimodal image probing.
  - Automatic fallback to Alibaba Token Plan (`qwen3.8-flash` / `qwen4-max` via Cloudflare `TranslateWorker`) whenever the local model is unavailable, downloading, or `Cloud deep` is chosen.
- **First-principles Pocket Interpreter UI + Hold-to-Talk + Multi-Language**:
  - Streamable multi-language translation protocol (`===<code>` blocks, `primary` hero phrase, `~~~` phonetic reading transcript, `---` concise note, `lang:<code>` auto-detected speech language).
  - Warm tactile editorial palette (`zyzz.config.ts`), prominent `Your language ⇄ Destination language` pill + `+ Multi-lang` selector (up to 3 simultaneous target languages), honest AI engine badge, bilingual/multi-language transcript cards with per-language `Speak`, `Show big` full-screen flashcard modal, `Copy`, and one-tap refine chips (`More polite`, `Shorter`, `Word breakdown`).
  - WeChat/DeepSeek-style **Hold to talk** (`apps/web/src/voice/SpeechInput.ts`): hold to record, release to transcribe into the composer using on-device Chrome Prompt API `audio` input (`MediaRecorder` -> Gemini Nano) first with Web Speech API fallback.
- **Verification**: Full `heavy --wait bun run check` gate (static checks, build, browser + Worker bundle budgets, Story/Scene/Play/HybridTransport/protocol/server tests, and real `workerd` native acceptance test) green with zero suppression debt.

## Next

- Optional: first live deploy (`bun run deploy:dev`), offline phrasebook persistence in IndexedDB, or live preview via `bun run dev:cf`.
