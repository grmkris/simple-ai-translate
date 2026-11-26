import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { spawnCapture } from './spawn-capture.ts'
import { oxlintEnv } from './tsrs-lint.ts'

const repoRoot = path.resolve(import.meta.dirname, '..')
const bin = (name: string) => path.join(repoRoot, 'node_modules', '.bin', name)
const CODE = /\.(?:[cm]?[jt]s)$/u
const FORMATTED = /\.(?:[cm]?[jt]s|json|jsonc|md|css)$/u
const AGENT_FILE = /(?:^|\/)(?:AGENTS\.md|CLAUDE\.md)$|^(?:\.agents|\.claude|\.codex|\.cursor)\/|^\.mcp\.json$/u
const GRAPH_FILE = /(?:^|\/)package\.json$|^tools\/quality\/graph\.ts$/u

interface StepResult {
  readonly step: string
  readonly outcome: 'pass' | 'fail' | 'skipped'
  readonly detail: string
}

const run = (command: readonly string[], env = process.env) => spawnCapture(command, { cwd: repoRoot, env })

const toRelative = (input: string): string =>
  path.relative(repoRoot, path.resolve(repoRoot, input)).split(path.sep).join('/')

const expand = async (inputs: readonly string[]) => {
  const files = new Set<string>()
  const missing: string[] = []
  for (const input of inputs.map(toRelative)) {
    const abs = path.join(repoRoot, input)
    if (!existsSync(abs)) {
      missing.push(input)
      continue
    }
    if (!statSync(abs).isDirectory()) {
      files.add(input)
      continue
    }
    const listed = await run(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '--', input])
    for (const file of listed.stdout.split('\n').filter((line) => line !== '')) {
      if (existsSync(path.join(repoRoot, file))) files.add(file)
    }
  }
  return { files: [...files].toSorted(), missing }
}

const tail = (text: string): string => text.trim().split('\n').slice(-20).join('\n')
const makeStep = (step: string, passed: boolean, detail: string): StepResult => ({
  step,
  outcome: passed ? 'pass' : 'fail',
  detail,
})
const skipped = (step: string, detail: string): StepResult => ({ step, outcome: 'skipped', detail })

const checkFormat = async (files: readonly string[]): Promise<StepResult> => {
  const targets = files.filter((file) => FORMATTED.test(file))
  if (targets.length === 0) return skipped('format', 'no formatted files')
  const result = await run([
    bin('oxfmt'),
    '-c',
    'oxfmt.config.ts',
    '--check',
    '--no-error-on-unmatched-pattern',
    ...targets,
  ])
  return makeStep(
    'format',
    result.exitCode === 0,
    result.exitCode === 0 ? `${targets.length} files` : tail(result.stdout),
  )
}

const checkLint = async (files: readonly string[]): Promise<StepResult> => {
  const targets = files.filter((file) => CODE.test(file))
  if (targets.length === 0) return skipped('lint', 'no code files')
  const result = await run([bin('oxlint'), '-c', 'oxlint.config.ts', '--max-warnings', '0', ...targets], oxlintEnv())
  return makeStep(
    'lint',
    result.exitCode === 0,
    result.exitCode === 0 ? `${targets.length} files` : tail(`${result.stdout}\n${result.stderr}`),
  )
}

const checkTypecheck = async (files: readonly string[]): Promise<StepResult> => {
  if (!files.some((file) => CODE.test(file) || file.endsWith('.json'))) return skipped('typecheck', 'no code')
  const result = await run(['bun', 'tools/typecheck.ts'])
  return makeStep('typecheck', result.exitCode === 0, tail(`${result.stdout}\n${result.stderr}`))
}

const checkTests = async (files: readonly string[]): Promise<StepResult> => {
  const code = files.filter((file) => CODE.test(file))
  if (code.length === 0) return skipped('tests', 'no code')
  const result = await run([bin('vitest'), 'related', '--run', '--passWithNoTests', ...code])
  const summary =
    result.stdout
      .split('\n')
      .find((line) => /^\s*Tests\s/u.test(line))
      ?.trim() ?? 'no related tests'
  return makeStep('tests', result.exitCode === 0, result.exitCode === 0 ? summary : tail(result.stdout))
}

const checkScript = async (name: string, script: string, files: readonly string[], match: RegExp) => {
  if (!files.some((file) => match.test(file))) return skipped(name, 'nothing it checks')
  const result = await run(['bun', 'run', script])
  return makeStep(name, result.exitCode === 0, tail(`${result.stdout}\n${result.stderr}`))
}

const inputs = Bun.argv.slice(2)
if (inputs.length === 0) {
  console.error('usage: bun run check:files <path>...')
  process.exit(2)
}
const { files, missing } = await expand(inputs)
for (const file of missing) console.error(`check:files: ${file} does not exist`)
const results = [
  await checkFormat(files),
  await checkLint(files),
  await checkTypecheck(files),
  await checkTests(files),
  await checkScript('graph', 'graph:check', files, GRAPH_FILE),
  await checkScript('agents', 'agents:check', files, AGENT_FILE),
]
for (const result of results) {
  console.log(`${result.outcome.padEnd(7)} ${result.step.padEnd(9)} ${result.detail.split('\n')[0] ?? ''}`)
  if (result.outcome === 'fail') console.log(result.detail.replace(/^/gmu, '          '))
}
process.exitCode = missing.length === 0 && results.every((result) => result.outcome !== 'fail') ? 0 : 1
