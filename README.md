# simple-ai-translate

Agent-native TypeScript monorepo built on **Bun**, **Effect 4**, **Effect UI** (`@effect/ui`, `@effect/ui-kit`, `@effect/ui-devtools`), **Tailwind CSS v4**, **Vite 8**, **Vitest 5**, **`@effect/tsgo` (`tsrs`)**, and type-aware **Oxlint (`tsrs-lint`)**.

## Quick start

```bash
bun install --frozen-lockfile
bun run dev          # Vite dev server + Effect UI DevTools MCP at http://127.0.0.1:4774/mcp
bun run check        # full static, typecheck, lint, build, bundle budget, and test gate
```

See [AGENTS.md](AGENTS.md), [STANDARDS.md](STANDARDS.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and [docs/STATUS.md](docs/STATUS.md).
