import { readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { Schema } from 'effect'

const Budget = Schema.Struct({ bytes: Schema.Number, why: Schema.String })
const Budgets = Schema.Struct({
  browserInitialGzip: Budget,
  browserAllGzip: Budget,
})
const Chunk = Schema.Struct({
  file: Schema.String,
  isEntry: Schema.optional(Schema.Boolean),
  imports: Schema.optional(Schema.Array(Schema.String)),
  css: Schema.optional(Schema.Array(Schema.String)),
})
const Manifest = Schema.Record(Schema.String, Chunk)

const budgets = Schema.decodeUnknownSync(Schema.fromJsonString(Budgets))(await readFile('tools/budgets.json', 'utf8'))
const client = 'apps/web/dist'
const manifest = Schema.decodeUnknownSync(Schema.fromJsonString(Manifest))(
  await readFile(`${client}/.vite/manifest.json`, 'utf8'),
)
const gzipOf = async (file: string) => gzipSync(await readFile(`${client}/${file}`)).byteLength

const initial = new Set<string>()
const visit = (key: string) => {
  const chunk = manifest[key]
  if (chunk === undefined || initial.has(chunk.file)) return
  initial.add(chunk.file)
  for (const css of chunk.css ?? []) initial.add(css)
  for (const imported of chunk.imports ?? []) visit(imported)
}
const entries = Object.entries(manifest).filter(([, chunk]) => chunk.isEntry === true)
if (entries.length === 0) throw new Error('No browser entry in client manifest; run bun run build first')
for (const [key] of entries) visit(key)
const all = new Set(Object.values(manifest).flatMap((chunk) => [chunk.file, ...(chunk.css ?? [])]))

let initialGzip = 0
for (const file of initial) initialGzip += await gzipOf(file)
let totalGzip = 0
for (const file of all) totalGzip += await gzipOf(file)

const measured: ReadonlyArray<readonly [string, number, typeof Budget.Type]> = [
  ['browserInitialGzip', initialGzip, budgets.browserInitialGzip],
  ['browserAllGzip', totalGzip, budgets.browserAllGzip],
]
const over = measured.flatMap(([name, bytes, budget]) =>
  bytes > budget.bytes ? [`${name}: ${bytes} bytes over its ${budget.bytes}-byte budget`] : [],
)
console.log(`Bundle budgets: initial browser ${initialGzip} gzip bytes; all browser ${totalGzip} gzip bytes`)
if (over.length > 0) throw new Error(`Bundle budgets exceeded (tools/budgets.json):\n${over.join('\n')}`)
