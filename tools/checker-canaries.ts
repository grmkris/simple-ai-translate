import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { effectTsrsBinary, parseEffectTsrsOutput } from './effect-tsrs.ts'
import { oxlintEnv } from './tsrs-lint.ts'

const root = resolve(import.meta.dir, '..')
await mkdir(`${root}/.artifacts`, { recursive: true })
const directory = await mkdtemp(`${root}/.artifacts/checker-canaries-`)
const run = async (args: string[], env = process.env) => {
  const child = Bun.spawn(args, { cwd: root, env, stdout: 'pipe', stderr: 'pipe' })
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  if (code !== 0 && code !== 1 && code !== 2)
    throw new Error(`Canary checker failed to run (${code}): ${stdout}${stderr}`)
  return { stdout, stderr, code }
}
const tsrsBinary = effectTsrsBinary()
try {
  await writeFile(
    `${directory}/tsconfig.json`,
    JSON.stringify({ extends: `${root}/tsconfig.json`, files: ['fixture.ts'], include: [], exclude: [] }),
  )
  await writeFile(
    `${directory}/fixture.ts`,
    `import { Effect } from 'effect'
export const wrong: string = 42
export const floats = () => { Effect.succeed(1) }
`,
  )
  const effect = await run([tsrsBinary, '--noEmit', '-p', `${directory}/tsconfig.json`])
  const output = parseEffectTsrsOutput(effect.stdout)
  if (
    effect.stderr.trim() !== '' ||
    !output.typescriptDiagnostics.some(({ code }) => code === 2322) ||
    !output.diagnostics.some(({ name }) => name === 'floatingEffect')
  ) {
    throw new Error(`Type/Effect canary missed expected errors: ${effect.stdout}${effect.stderr}`)
  }
  const reference = await run([`${root}/node_modules/.bin/tsrs`, '--noEmit', '-p', `${directory}/tsconfig.json`])
  if (reference.code === 0 || !reference.stdout.includes('TS2322'))
    throw new Error(`Reference checker missed canaries: ${reference.stdout}${reference.stderr}`)
  await writeFile(
    `${directory}/fixture.ts`,
    `import { Effect, Predicate } from 'effect'
export const bad = (value: object) => Reflect.get(value, 'key')
Promise.resolve(1)
export const tag = (value: { readonly _tag: 'Ready' | 'Done' }) => value._tag === 'Ready'
export const loose = (value: any): unknown => value
export const asserted = (value: string | undefined) => value!.length
export const caught = (work: Effect.Effect<number, { readonly _tag: 'Gone' }>) => work.pipe(Effect.catchIf((error) => Predicate.isTagged(error, 'Gone'), () => Effect.succeed(0)))
`,
  )
  const lint = await run(
    [
      `${root}/node_modules/.bin/oxlint`,
      '-c',
      'oxlint.config.ts',
      '--no-ignore',
      '--tsconfig',
      `${directory}/tsconfig.json`,
      '--format',
      'json',
      `${directory}/fixture.ts`,
    ],
    oxlintEnv(),
  )
  for (const rule of [
    'no-floating-promises',
    'no-reflect-get',
    'no-manual-tag-comparison',
    'prefer-tagged-error-handling',
    'no-explicit-any',
    'no-non-null-assertion',
  ])
    if (lint.code !== 1 || !lint.stdout.includes(rule))
      throw new Error(`Lint canary missed ${rule}: ${lint.stdout}${lint.stderr}`)
  console.log('Checker canaries: TypeScript, Effect, type-aware lint and anti-slop all rejected invalid code')
} finally {
  await rm(directory, { recursive: true, force: true })
}
