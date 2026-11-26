import { describe, expect, test } from 'vitest'
import { effectTsrsBinary, installedTsrsVersion, parseEffectTsrsOutput, supportedTsrsVersions } from './effect-tsrs.ts'

describe('effect-tsrs', () => {
  test('resolves packaged tsrs binary matching installed tsrs version', () => {
    const version = installedTsrsVersion()
    expect(supportedTsrsVersions()).toContain(version)
    expect(effectTsrsBinary()).toContain(version)
  })

  test('separates TypeScript and Effect diagnostics', () => {
    const parsed = parseEffectTsrsOutput(
      [
        "apps/web/src/App.ts(10,3): error TS2322: Type 'number' is not assignable to type 'string'.",
        'apps/web/src/App.ts(12,5): error TS377001: Floating effect effect(floatingEffect)',
      ].join('\n'),
    )
    expect(parsed.typescriptDiagnostics).toHaveLength(1)
    expect(parsed.typescriptDiagnostics[0]?.code).toBe(2322)
    expect(parsed.diagnostics).toHaveLength(1)
    expect(parsed.diagnostics[0]?.name).toBe('floatingEffect')
  })
})
