import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { lstat, readFile, readlink, readdir } from 'node:fs/promises'
import path from 'node:path'
import { Schema } from 'effect'

const CopiedFiles = Schema.Struct({
  source: Schema.String,
  files: Schema.Array(Schema.Struct({ path: Schema.String, sha256: Schema.String })),
})

const Snapshot = Schema.Struct({
  repository: Schema.String,
  ref: Schema.String,
  commit: Schema.String.check(Schema.isPattern(/^[0-9a-f]{40}$/)),
  license: Schema.String,
  copies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  treeSha256: Schema.String,
})
const Manifest = Schema.Record(Schema.String, Snapshot)

const root = path.resolve(import.meta.dir, '..')
const antiSlop = 'tools/oxlint/anti-slop'

const sha256Of = (content: string | Buffer) => createHash('sha256').update(content).digest('hex')

const verifyAntiSlop = async () => {
  const { source, files } = Schema.decodeUnknownSync(Schema.fromJsonString(CopiedFiles))(
    await readFile(path.join(root, 'tools/anti-slop.json'), 'utf8'),
  )
  const present = (await readdir(path.join(root, antiSlop), { recursive: true, withFileTypes: true }))
    .filter((entry) => !entry.isDirectory())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)))
  const recorded = new Set(files.map((file) => file.path))
  const unrecorded = present.filter((file) => !recorded.has(file))
  if (unrecorded.length !== 0) throw new Error(`Unrecorded vendored files: ${unrecorded.join(', ')}`)
  for (const file of files) {
    if (sha256Of(await readFile(path.join(root, file.path))) !== file.sha256) {
      throw new Error(`Vendored source changed: ${file.path}; restore from ${source}`)
    }
  }
  console.log(`Verified ${antiSlop} (${files.length} files) at ${source}`)
}

const treeSha256 = async (directory: string): Promise<{ readonly files: number; readonly sha256: string }> => {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true })
  const lines: string[] = []
  for (const entry of entries) {
    if (entry.isDirectory()) continue
    const absolute = path.join(entry.parentPath, entry.name)
    const relative = path.relative(directory, absolute)
    const content = (await lstat(absolute)).isSymbolicLink() ? await readlink(absolute) : await readFile(absolute)
    lines.push(`${sha256Of(content)}  ${relative}\n`)
  }
  lines.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
  return { files: lines.length, sha256: sha256Of(lines.join('')) }
}

const verifyRepos = async () => {
  const manifestPath = path.join(root, 'repos/sources.json')
  if (!existsSync(manifestPath)) return
  const manifest = Schema.decodeUnknownSync(Schema.fromJsonString(Manifest))(await readFile(manifestPath, 'utf8'))
  for (const entry of await readdir(path.join(root, 'repos'), { withFileTypes: true })) {
    if (entry.isDirectory() && manifest[entry.name] === undefined) {
      throw new Error(`repos/${entry.name} has no entry in repos/sources.json`)
    }
  }
  for (const [name, snapshot] of Object.entries(manifest)) {
    const actual = await treeSha256(path.join(root, 'repos', name))
    if (actual.sha256 !== snapshot.treeSha256) {
      throw new Error(`repos/${name} differs from ${snapshot.repository}@${snapshot.commit}; never edit vendored docs`)
    }
    for (const [target, source] of Object.entries(snapshot.copies ?? {})) {
      const [copy, original] = await Promise.all([
        readFile(path.join(root, target)),
        readFile(path.join(root, 'repos', name, source)),
      ])
      if (!copy.equals(original)) {
        throw new Error(`${target} differs from repos/${name}/${source}; never edit the vendored copy`)
      }
    }
    console.log(`Verified repos/${name} (${actual.files} files) at ${snapshot.repository}@${snapshot.ref}`)
  }
}

await verifyAntiSlop()
await verifyRepos()
