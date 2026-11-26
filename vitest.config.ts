import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts', 'tools/**/*.test.ts'],
    exclude: ['**/*.native.test.ts', '**/node_modules/**'],
    isolate: false,
    reporters: process.stdout.isTTY ? ['default'] : ['dot'],
    maxWorkers: process.env['CI'] === 'true' ? 6 : 4,
    testTimeout: 10000,
    restoreMocks: true,
  },
})
