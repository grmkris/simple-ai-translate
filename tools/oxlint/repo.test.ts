import { describe, expect, test } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const repoRoot = path.resolve(import.meta.dirname, '../..')

const lintSnippet = (fileName: string, code: string, rule: string): readonly string[] => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'repo-oxlint-rule-'))
  try {
    const file = path.join(dir, fileName)
    const config = path.join(dir, 'oxlint.json')
    writeFileSync(file, code)
    writeFileSync(
      config,
      JSON.stringify({
        categories: { correctness: 'off' },
        jsPlugins: [path.join(repoRoot, 'tools/oxlint/repo.ts')],
        rules: { [rule]: 'error' },
      }),
    )
    const result = spawnSync(
      path.join(repoRoot, 'node_modules/.bin/oxlint'),
      ['-c', config, '--format', 'json', file],
      { cwd: repoRoot, encoding: 'utf8' },
    )
    const parsed: unknown = JSON.parse(result.stdout || '{"diagnostics":[]}')
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('diagnostics' in parsed) ||
      !Array.isArray(parsed.diagnostics)
    )
      return []
    return parsed.diagnostics.map((d: unknown) =>
      typeof d === 'object' && d !== null && 'code' in d && typeof d.code === 'string' ? d.code : '',
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe('repo custom oxlint plugin', () => {
  test('no-comments rejects prose and JSDoc while allowing mechanical directives', () => {
    expect(lintSnippet('a.ts', '// explanatory prose\nexport const x = 1\n', 'repo/no-comments')).toEqual([
      'repo(no-comments)',
    ])
    expect(
      lintSnippet(
        'a.ts',
        '/** @internal */\nexport const x = 1\n// oxlint-disable-next-line no-console -- needed for CLI output\n',
        'repo/no-comments',
      ),
    ).toEqual([])
  })

  test('no-unbounded-fanout flags dynamic concurrency unbounded but allows tuple Effect.all', () => {
    expect(
      lintSnippet(
        'a.ts',
        "export const f = (xs: string[]) => Effect.forEach(xs, g, { concurrency: 'unbounded' })\n",
        'repo/no-unbounded-fanout',
      ),
    ).toEqual(['repo(no-unbounded-fanout)'])
    expect(
      lintSnippet(
        'a.ts',
        "export const f = () => Effect.all([a, b], { concurrency: 'unbounded' })\n",
        'repo/no-unbounded-fanout',
      ),
    ).toEqual([])
  })

  test('no-unbounded-retry flags bare Schedule.exponential and allows bounded retries', () => {
    expect(
      lintSnippet(
        'a.ts',
        "export const f = Effect.retry(x, Schedule.exponential('10 millis'))\n",
        'repo/no-unbounded-retry',
      ),
    ).toEqual(['repo(no-unbounded-retry)'])
    expect(
      lintSnippet(
        'a.ts',
        "export const f = Effect.retry(x, { times: 2, schedule: Schedule.exponential('10 millis') })\n",
        'repo/no-unbounded-retry',
      ),
    ).toEqual([])
  })

  test('no-throw-in-effect-gen flags direct throw in Effect.gen/fn and allows caught throw', () => {
    expect(
      lintSnippet(
        'a.ts',
        "export const f = Effect.gen(function* () { throw new Error('boom') })\n",
        'repo/no-throw-in-effect-gen',
      ),
    ).toEqual(['repo(no-throw-in-effect-gen)'])
    expect(
      lintSnippet(
        'a.ts',
        "export const f = Effect.gen(function* () { try { throw new Error('boom') } catch { return 1 } })\n",
        'repo/no-throw-in-effect-gen',
      ),
    ).toEqual([])
  })

  test('no-effect-run-outside-boundary flags Effect.runPromise', () => {
    expect(
      lintSnippet('a.ts', 'export const f = Effect.runPromise(x)\n', 'repo/no-effect-run-outside-boundary'),
    ).toEqual(['repo(no-effect-run-outside-boundary)'])
  })

  test('no-test-code-in-src flags vitest imports', () => {
    expect(
      lintSnippet('a.ts', "import { expect } from 'vitest'\nexport const f = expect\n", 'repo/no-test-code-in-src'),
    ).toEqual(['repo(no-test-code-in-src)'])
  })

  test('no-test-retries, no-tautological-expect, and no-test-sleeps catch test anti-patterns', () => {
    expect(lintSnippet('a.test.ts', "test('x', { retry: 2 }, () => {})\n", 'repo/no-test-retries')).toEqual([
      'repo(no-test-retries)',
    ])
    expect(lintSnippet('a.test.ts', 'expect(1).toBe(1)\n', 'repo/no-tautological-expect')).toEqual([
      'repo(no-tautological-expect)',
    ])
    expect(
      lintSnippet('a.test.ts', "export const f = () => Effect.sleep('10 millis')\n", 'repo/no-test-sleeps'),
    ).toEqual(['repo(no-test-sleeps)'])
  })
})
