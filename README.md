# Pocket Translate (`simple-ai-translate`)

A 100% local-first, offline-capable pocket interpreter that runs translation, situational reply drafting, speech-to-text, and neural voices directly on your device — no cloud AI APIs, no accounts, no server secrets.

Live demo: **[t.kris.gg](https://t.kris.gg)**

## Highlights

- **100% On-Device Translation & Drafting**
  - **Chrome Built-in AI (`Translator` & `LanguageModel`)**: 0 MB native fast-path when supported.
  - **Fast Translator (`~106 MB`)**: `Xenova/opus-mt-en-mul` / `mul-en` for instant direct translation across 29 languages on mobile CPU.
  - **Selectable Local LLMs (`@huggingface/transformers@4.3.2`)**:
    - **Gemma 3 270M** (`Lite`, `~275 MB`) — lightest Google Gemma, fast & iOS-safe.
    - **Qwen3 0.6B** (`Balanced`, `~550 MB`) — 31-language translation & reply drafting.
    - **Gemma 3 1B** (`Quality`, `~765 MB`) — stronger European languages & natural tone.
    - **Gemma 4 E2B** (`Desktop + Photo`, `~3.2 GB`) — multimodal text + offline photo translation via WebGPU.
- **Cross-Device Voice Input & Output**
  - **Speech-to-Text**: OS `SpeechRecognition` (0 MB) + optional **Whisper Base** (`~75 MB`, 31 languages) using raw 16 kHz PCM capture (`AudioWorklet`) so hold-to-talk works cleanly on iOS Safari & PWAs.
  - **Text-to-Speech**: `Kokoro-82M` (English) + 25 Piper ONNX neural voices (stored in OPFS) + OS speech fallback.
- **Pocket-First Gesture Dock & First-Run Onboarding**
  - Guided 3-step first-run setup explains on-device privacy, lets you pick your starting languages, and downloads an offline model with live progress before you begin.
  - Up to 4 live language mics in one monochrome dock: hold & release to translate, slide up (`↑`) to draft a natural reply, slide left (`←`) to cancel.

## Tech Stack

- **Runtime & Build**: Bun 1.4, Vite 8, Tailwind CSS v4 (`oklch()` semantic tokens)
- **Framework**: Effect 4 + Effect UI (`@effect/ui`, `@effect/ui-kit`, `@effect/ui-devtools`)
- **Edge Hosting**: Alchemy v2 + Cloudflare Workers Static Assets
- **Verification**: `@effect/tsgo` (`tsrs`), type-aware Oxlint (`tsrs-lint`), Vitest 5 (`Story`, `HtmlScene`, `HtmlPlay`), real `workerd` native acceptance tests

## Quick Start

```bash
bun install --frozen-lockfile
bun run dev          # local API + Vite dev server + Effect UI DevTools MCP
bun run check        # full static, lint, typecheck, build, bundle, unit, and real workerd test gate
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/STATUS.md](docs/STATUS.md) for architecture details and current status.
