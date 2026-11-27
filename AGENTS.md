# simple-ai-translate

Master agent instructions. `CLAUDE.md` is a symlink to this file (`repoagents`); always edit `AGENTS.md`. Read `STANDARDS.md`, `HUMANS.md`, `docs/ARCHITECTURE.md`, and `docs/STATUS.md` before substantial work.

## Workflow and git discipline

Work on `dev`. Commit each coherent green slice sequentially using explicit `git add <paths>`. Never `git stash`, `git reset --hard`, `git checkout -- <file>`, `git restore`, or `git add -A`/`.`. Run expensive local checks through `heavy --wait` and never pipe `heavy` (exit 75 means retry).

For isolated parallel tracks on netcup, create linked worktrees on XFS:

```bash
git twig new --detach /srv/cache/worktrees/simple-ai-translate/<task> HEAD
cd /srv/cache/worktrees/simple-ai-translate/<task>
bun run setup:worktree
```

Clean merged, clean, unlocked worktrees with `bun run prune:worktrees` (dry-run by default; pass `--apply`).

## Commands

```bash
bun install --frozen-lockfile
heavy --wait bun run check              # full static + build + bundle + unit + real workerd native test gate
heavy --wait bun run check:static       # parallel lint-checks + build-checks lanes
bun run check:files <paths...>          # fast inner-loop check (format, lint, typecheck, related tests)
bun run format                          # oxfmt --write
bun run format:check                    # oxfmt --check
heavy --wait bun run typecheck          # @effect/tsgo packaged tsrs (TypeScript 7 + Effect 4 diagnostics)
heavy --wait bun run lint               # type-aware Oxlint via tsrs-lint (TSRS_FAST=0) + anti-slop + repo rules
heavy --wait bun run test:unit          # Vitest (bun test is guarded for *.native.test.ts only)
heavy --wait bun run test:native        # build + real workerd acceptance test via @alchemy.run/test/Bun
bun run build                           # Vite 8 client build (Tailwind CSS v4 + manifest)
bun run bundle:check                    # browser gzip + TranslateWorker Rolldown budgets in tools/budgets.json
bun run dev                             # local Bun API + Vite dev server + Effect UI DevTools MCP at http://127.0.0.1:4774/mcp
bun run dev:cf                          # local Cloudflare Workers dev via Alchemy v2 (workerd + static assets)
bun run plan:dev                        # dry-run Alchemy v2 Cloudflare plan for dev stage
bun run deploy:dev                      # deploy to Cloudflare Workers (dev stage)
bun run plan:prod                       # dry-run Alchemy v2 Cloudflare plan for prod stage
bun run deploy:prod                     # deploy to Cloudflare Workers (prod stage)
bun run agents:sync                     # sync CLAUDE.md, .claude/skills, .codex/config.toml, .cursor/mcp.json
bun run agents:check                    # verify zero agent-config drift + skill provenance hashes
bun run lint:workflows                  # SHA-pinned actionlint
bun run lint:secrets                    # SHA-pinned gitleaks (staged + recent commits)
bun run deps:outdated                   # report pinned npm packages behind latest
```

## Stack

Exact pinned versions in root `package.json` workspaces catalog:

- **Runtime & Package Manager**: Bun 1.4.4 (`bunfig.toml` with `exact = true` and 72h `minimumReleaseAge`).
- **Core**: Effect 4 (`effect@4.1.5`), `@effect/platform-browser`, `@effect/platform-bun`, `@effect/platform-node`, `@effect/vitest`.
- **Frontend**: Effect UI (`@effect/ui`, `@effect/ui-kit`, `@effect/ui-devtools` pinned to exact `pkg.pr.new` commit `87a704b`), Tailwind CSS v4 (`@tailwindcss/vite` with semantic `oklch()` tokens in `apps/web/src/app.css`), Vite 8.
- **Deployment & Edge**: Alchemy v2 (`alchemy@2.0.0-beta.87`, `@alchemy.run/cloudflare`, `@alchemy.run/test`) deploying a single-origin Effect-native Cloudflare Worker (`TranslateWorker`) with Static Assets (`apps/web/dist`), `runWorkerFirst: ['/api/*']`, Cloudflare Observability logs + traces, and real `workerd` native acceptance tests (`*.native.test.ts`).
- **Type Safety & Linting**: `@effect/tsgo` packaged `tsrs` (TypeScript 7 + Effect 4 diagnostics in one pass, zero fallback), `oxlint` with type-aware `tsrs-lint` (`TSRS_FAST=0`), `oxfmt`, vendored `anti-slop` + `anti-slop/effect`, custom `tools/oxlint/repo.ts`, `oxlint-plugin-complexity`, `knip`, `jscpd`.
- **Testing**: Vitest 5 + `@effect/vitest` + Effect UI's `Story`, `HtmlScene`, and `HtmlPlay` (`TestClock`).

Read installed library sources and vendored docs before using unfamiliar APIs:

- `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/src/index.md` for Effect 4.
- `EFFECT_UI.md` (copied verbatim from `repos/effect-ui/LLMS.md`, hash-verified by `vendor:check`) and `repos/effect-ui/DEVTOOLS.md` for Effect UI and DevTools MCP.

## Effect UI DevTools & MCP

When `bun run dev` runs, `DevToolsVite.plugin({ dispatch: true })` starts the Effect UI DevTools MCP server at `http://127.0.0.1:4774/mcp` (configured in `.mcp.json` as `effect-ui`) and injects the in-page inspector overlay + WebMCP tools (`effect_ui_*`). Agents can inspect live sessions, Component instances, message timelines, state diffs, causal chains, time-travel snapshots, and dispatch decoded messages without scraping DOM. Keep sensitive values out of Component Models or wrap them in `Schema.Redacted`.

## Workspace map

- `packages/protocol`: browser-safe shared Effect Schemas, language definitions, and tagged errors (`@simple-ai-translate/protocol`).
- `packages/server`: Effect 4 backend services and layers (`@simple-ai-translate/server`), cleanly isolated from browser bundles.
- `apps/web`: Effect UI + `@effect/ui-kit` + Tailwind CSS v4 web application, SSR entry (`src/entry.server.ts`), browser entry (`src/entry.ts`), and `Story`/`HtmlScene`/`HtmlPlay` suites (`@simple-ai-translate/web`).
- `tools/`: deterministic quality gates, custom oxlint plugin, vendored `anti-slop`, checker canaries, bundle budgets, worktree helpers.
- `repos/effect-ui`: read-only hash-verified Effect UI reference docs (`LLMS.md`, `README.md`, `DEVTOOLS.md`, `LICENSE`).

## Skills and agent config

`.agents/skills` and `.mcp.json` are canonical; `bun run agents:sync` derives `CLAUDE.md`, `.claude/skills/*`, `.codex/config.toml`, and `.cursor/mcp.json`, and `bun run agents:check` enforces zero drift in CI. Load matching skills before work:

- Core & UI: `effect`, `effect-ui`, `domain-modeling`, `test-behaviour`, `investigate-a-failure`, `git-twig`.
- Design & motion: `frontend-design`, `good-css`, `make-interfaces-feel-better`, `animate`, `animation-vocabulary`, `review-animations`, `find-animation-opportunities`, `web-perf`.
- Infra & review: `learn-alchemy`, `workers-best-practices`, `durable-objects`, `wrangler`, `grilling`, `unslop`, `humanizer`, `thermo-nuclear-review`, `thermo-nuclear-code-quality-review`.

This file and `STANDARDS.md` win where a vendored skill disagrees (for example if a skill suggests React instead of Effect UI).

## Definition of done

A change is done when `heavy --wait bun run check` passes with zero errors and zero warnings, suppression debt in `tools/suppressions.json` did not grow unreviewed, behaviour is verified at the right test layer (`Story` / `HtmlScene` / `HtmlPlay` / service unit tests), and `docs/STATUS.md` reflects current reality.
