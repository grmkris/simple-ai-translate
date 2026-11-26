import { existsSync } from 'node:fs'
import path from 'node:path'
import { Option, Schema } from 'effect'

const repoRoot = path.resolve(import.meta.dirname, '..')
const FORMATTABLE = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json', '.jsonc', '.css'])

const HookPayload = Schema.Struct({
  tool_input: Schema.optional(Schema.Struct({ file_path: Schema.optional(Schema.String) })),
})
const decodePayload = Schema.decodeUnknownOption(Schema.fromJsonString(HookPayload))

const extractFilePath = (raw: string): string | undefined => {
  const parsed = decodePayload(raw)
  if (Option.isNone(parsed)) return undefined
  const filePath = parsed.value.tool_input?.file_path
  return filePath !== undefined && filePath.length > 0 ? filePath : undefined
}

const main = async (): Promise<void> => {
  const raw = await new Response(Bun.stdin.stream()).text()
  if (raw.trim().length === 0) return
  const target = extractFilePath(raw)
  if (target === undefined) return
  const resolved = path.resolve(repoRoot, target)
  const rel = path.relative(repoRoot, resolved)
  if (rel.startsWith('..') || path.isAbsolute(rel)) return
  if (!existsSync(resolved) || !FORMATTABLE.has(path.extname(resolved))) return
  const oxfmt = path.join(repoRoot, 'node_modules/.bin/oxfmt')
  if (!existsSync(oxfmt)) return
  const child = Bun.spawn([oxfmt, '-c', path.join(repoRoot, 'oxfmt.config.ts'), '--write', resolved], {
    cwd: repoRoot,
    stdout: 'ignore',
    stderr: 'ignore',
  })
  await child.exited
}

await main()
