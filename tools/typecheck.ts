import { Schema } from 'effect'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { effectTsrsBinary, filterRealUnusedDirectives, parseEffectTsrsOutput, UNUSED_DIRECTIVE } from './effect-tsrs.ts'

const Config = Schema.Struct({
  compilerOptions: Schema.Struct({ plugins: Schema.Array(Schema.Struct({ name: Schema.String })) }),
})
const root = path.resolve(import.meta.dir, '..')
const config = Schema.decodeUnknownSync(Schema.fromJsonString(Config))(await readFile(`${root}/tsconfig.json`, 'utf8'))
if (!config.compilerOptions.plugins.some((plugin) => plugin.name === '@effect/language-service'))
  throw new Error('Effect diagnostics must be enabled')

const binary = effectTsrsBinary()
const child = Bun.spawn([binary, '--noEmit', '-p', `${root}/tsconfig.json`], {
  cwd: root,
  stdout: 'pipe',
  stderr: 'pipe',
})
const [stdout, stderr, code] = await Promise.all([
  new Response(child.stdout).text(),
  new Response(child.stderr).text(),
  child.exited,
])
if ((code !== 0 && code !== 1 && code !== 2) || stderr.trim() !== '')
  throw new Error(`Checker did not complete (${code}): ${stderr}`)

const output = parseEffectTsrsOutput(stdout)
const effectDiagnostics = filterRealUnusedDirectives(output.diagnostics)
const findings = [
  ...output.typescriptDiagnostics.filter((item) => item.severity === 'error'),
  ...effectDiagnostics.filter(
    (item) => item.severity === 'error' || item.severity === 'warning' || item.code === UNUSED_DIRECTIVE,
  ),
]
for (const finding of findings) {
  const file = finding.file === undefined ? 'project' : path.relative(root, finding.file)
  console.error(`${file}:${finding.line ?? 0} ${finding.name ?? finding.code}: ${finding.message}`)
}
console.log(`effect-tsgo tsrs: ${findings.length} findings`)
process.exit(findings.length === 0 ? 0 : 1)
