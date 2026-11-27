# Engineering Standards

Evergreen invariants enforced across `simple-ai-translate`. Rules here are cited by lint errors, CI gates, and reviews.

## STD-ARCH — Architecture and Boundaries

- **STD-ARCH-01:** Browser code (`apps/web`) imports shared contracts (`@simple-ai-translate/protocol`), never server adapters, `node:*`/`bun:*`/`cloudflare:*` builtins, or database code (`tools/graph-check.ts`).
- **STD-ARCH-02:** Every Effect UI Component owns only the state its own `update` mutates. Shared UI state lives in Providers (`shares`/`reads`), fetched data lives in `Query.Service`, and in-flight command status uses `h.isRunning(Command)` rather than manual loading booleans.
- **STD-ARCH-03:** Styling uses Tailwind CSS v4 (`@tailwindcss/vite`) with semantic `oklch()` design tokens in `apps/web/src/app.css` and shared recipes in `apps/web/src/ui.ts`, applied directly via Effect UI `.class(...)` and `data-*` attributes. Avoid scattered raw CSS files and dynamic inline `style` attributes.

## STD-EFF — Effect 4 Discipline

- **STD-EFF-01:** Never use `concurrency: 'unbounded'` on dynamic `Effect.forEach`, `Effect.all`, or `Stream.mapEffect`; never use unbounded retry schedules (`Schedule.exponential/spaced/fixed/forever` without `recurs`/`upTo`/`times`/`while`/`until`); never throw raw exceptions directly inside `Effect.gen`/`Effect.fn`/`Effect.fnUntraced`; never call `Effect.run*` outside declared runtime boundaries (`tools/lint-effect-boundaries.ts`).
- **STD-EFF-02:** Reusable effectful functions use `Effect.fn('SimpleAiTranslate.<Area>.<operation>')` for tracing spans (or `Effect.fnUntraced` for hot helpers). Expected failures use `Schema.TaggedError` in the error channel; untrusted boundary input is decoded with `Schema`.

## STD-LINT — Lint, Comments, and Zero Debt

- **STD-LINT-01:** Never weaken lint rules or grow `tools/suppressions.json` without review. Every disable directive or `SAFETY:` assertion must carry `-- <reason >= 20 chars>` (`tools/suppressions-check.ts`).
- **STD-LINT-02:** Rule per bug: when a bug or review catches a repeatable anti-pattern, land a deterministic lint rule or contract test in the same commit.
- **STD-LINT-03:** Prose and JSDoc comments in TypeScript/JavaScript source are forbidden (`repo/no-comments`). Express intent through names, types, Effect Schemas, and tests. Only mechanical directives (`oxlint-disable`, `@effect-diagnostics`, `@ts-*`, `@vitest-environment`, `@vite-ignore`, `@internal`, `#__PURE__`, `v8 ignore`), `SAFETY:`/`expected:` markers, triple-slash references, and legal headers are allowed.

## STD-TEST — Test Honesty and Verification

- **STD-TEST-01:** Tests must prove real behaviour without masking flakes: no test-level `retry`/`retryTimes` (`repo/no-test-retries`), no tautological constant assertions (`repo/no-tautological-expect`), no real-time sleeps in unit tests (`repo/no-test-sleeps` — use `TestClock`), and no test imports in production `src/` (`repo/no-test-code-in-src`).
- **STD-TEST-02:** Run Vitest suites with `bun run test:unit` or `bunx vitest run <file>`; `bun test` is reserved for `*.native.test.ts` (`tools/bun-test-guard.ts`).
- **STD-TEST-03:** Test Effect UI Components at the right layer: `Story` for pure state transitions and Commands, `HtmlScene` for accessible view markup/ARIA locators, and `HtmlPlay` with `TestClock` for end-to-end flows with real Commands and Layers.

## STD-GATE — CI, Supply Chain, and Memory Discipline

- **STD-GATE-01:** Run expensive local commands through `heavy --wait` and never pipe `heavy` (exit 75 means retry). Every GitHub Actions workflow pins actions to full 40-char commit SHAs and passes `bun run lint:workflows` (`actionlint`) and `bun run lint:secrets` (`gitleaks`).
- **STD-GATE-02:** All npm dependencies use exact versions (`exact = true`) with `minimumReleaseAge = 259200` (72h) in `bunfig.toml` and `bun install --frozen-lockfile` in CI. Preview `@effect/ui*` packages pin an exact `pkg.pr.new` commit SHA.
