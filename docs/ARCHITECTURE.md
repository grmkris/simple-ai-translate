# Architecture (`simple-ai-translate`)

## Dependency DAG

```text
apps/web (@simple-ai-translate/web)         ──► packages/protocol (@simple-ai-translate/protocol)
packages/server (@simple-ai-translate/server) ──► packages/protocol (@simple-ai-translate/protocol)
```

`tools/graph-check.ts` enforces this directed graph statically on every static check and CI run:

- `apps/web/src/entry.ts` and its entire transitive closure must remain browser-safe (zero `node:*`, `bun:*`, `cloudflare:*`, `@effect/platform-node`, `@effect/platform-bun`, `@effect/sql-*`, `drizzle-orm`, or `packages/server` imports).
- Workspace cross-imports must go through declared `package.json` `exports` and `workspace:*` dependencies.

## Frontend: Effect UI + zyzz

- **Components**: Self-contained Elm Architecture units (`Html.component`) with Schema-typed `props`, `model`, `message`, and optional `events`. Side effects are explicit `Command` values and `Subscription` streams; data fetching uses `Query.Service`; shared state uses `shares`/`reads` Providers.
- **Headless controls**: `@effect/ui-kit` supplies accessible keyboard/focus/ARIA behavior while views supply semantic HTML and `zyzz` styles.
- **Styling**: `apps/web/src/zyzz.config.ts` defines all design tokens (`color` with light/dark pairs, typography, spacing, radii, shadows, motion). `apps/web/src/Styled.ts` adapts `zyzz` `output: 'html'` objects cleanly onto Effect UI element builders.
- **Rendering**: `src/entry.ts` supports both `HtmlHydrate.hydrate` (when server-rendered `#state` exists) and `BrowserHost.mount` (dev/SPA), attaching `DevTools.layer` in dev only. `src/entry.server.ts` exposes `HtmlServer.renderToHtml` + `HtmlServer.serializeState` for SSR/prerendering.
- **Testing pyramid**:
  1. `*.story.test.ts` (`Story.make`): pure state-machine transitions and issued Commands.
  2. `*.scene.test.ts` (`HtmlScene.make` + `HtmlLocator`): view markup, ARIA roles/labels, and interactive state.
  3. `*.play.test.ts` (`HtmlPlay.make` + `TestClock`): full flows running real Commands and Layers with zero browser overhead.

## Backend: Effect 4

- `packages/server` defines Effect 4 services with `Context.Service` (or `ServiceMap.Service`), `Layer`, `Effect.fn` spans, and `Schema.TaggedError` errors.
- No `Effect.run*` calls exist inside `src/` outside declared runtime entrypoints (`tools/lint-effect-boundaries.ts`).
