import { defineConfig } from 'oxfmt'

export default defineConfig({
  singleQuote: true,
  semi: false,
  printWidth: 120,
  ignorePatterns: [
    'bun.lock',
    '**/dist/**',
    '**/.alchemy/**',
    '**/.wrangler/**',
    '.agents/**',
    '.claude/**',
    '.cursor/mcp.json',
    'repos/**',
    'EFFECT_UI.md',
    'tools/oxlint/anti-slop/**',
  ],
})
