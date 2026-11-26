---
name: zyzz
description: Style Effect UI views in apps/web with zyzz — typed design tokens, global rules, and the Effect UI adapter. Use before adding or changing any visual styling in apps/web.
---

# zyzz in `simple-ai-translate`

Styling uses `zyzz` (`zyzz/vite` in `apps/web/vite.config.ts` and `zyzz/oxlint` in `oxlint.config.ts`). There is no hand-written CSS and no Tailwind.

## Where things live

- `apps/web/src/zyzz.config.ts`: design tokens (`color`, `fontFamily`, `fontSize`, `gap`, `radius`, `transitionDuration`, `ease`, `shadow`) with `output: 'html'`. Every literal color or font family lives here.
- `apps/web/src/GlobalStyles.ts`: document defaults via `global` from `zyzz/web`. Discovered by `zyzz/vite`; never imported directly.
- Sibling `<Component>.styles.ts`: exported module-level `export const name = style({ ... })` definitions.
- `apps/web/src/Styled.ts`: Effect UI adapter — `styled(h.div, styles.card()).children(...)` or `styled(Button(h, ...), styles.primaryButton())`. Combine styles with `cx(a(), b())` from `zyzz`.

## Rules

- Use token names on token-mapped properties (`color: 'inkMuted'`, `borderColor: 'border'`, `borderRadius: 'panel'`). Write borders and outlines as longhands so colors use tokens.
- Pass `style()` a literal object at module scope.
- Never use dynamic inline `style` attributes; model states with variants, pseudo-selectors, or `data-*` selectors.
- Tests locate elements by ARIA role, label, or text (`HtmlLocator`), never by generated class names.
- `bun run typecheck` checks token names and CSS value types; `bun run lint` runs `zyzz/valid-styles`; `bun run unused:production` flags unused styles.
- CSS target baseline is Chrome/Edge 123, Firefox 120, Safari 17.5 (`build.cssTarget`).
