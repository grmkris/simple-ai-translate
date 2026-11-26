import { existsSync } from 'node:fs'
import path from 'node:path'

const tsrsLint = path.join(import.meta.dir, '..', 'node_modules', '.bin', 'tsrs-lint')

export const oxlintEnv = (): NodeJS.ProcessEnv => {
  if (!existsSync(tsrsLint)) throw new Error(`tsrs-lint: ${tsrsLint} is missing; run bun install`)
  return { ...process.env, OXLINT_TSGOLINT_PATH: tsrsLint, TSRS_FAST: '0' }
}
