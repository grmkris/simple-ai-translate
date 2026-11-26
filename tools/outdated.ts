import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Schema } from 'effect'

const RootPackage = Schema.Struct({
  workspaces: Schema.Struct({
    catalog: Schema.Record(Schema.String, Schema.String),
  }),
  devDependencies: Schema.Record(Schema.String, Schema.String),
})
const RegistryInfo = Schema.Struct({ version: Schema.String })

const root = path.resolve(import.meta.dirname, '..')
const manifest = Schema.decodeUnknownSync(Schema.fromJsonString(RootPackage))(
  await readFile(path.join(root, 'package.json'), 'utf8'),
)

const pins = new Map<string, string>()
for (const [name, version] of Object.entries(manifest.workspaces.catalog)) pins.set(name, version)
for (const [name, version] of Object.entries(manifest.devDependencies)) {
  if (version !== 'catalog:') pins.set(name, version)
}

const checks = [...pins.entries()]
  .filter(([, version]) => !version.startsWith('https://'))
  .map(async ([name, current]) => {
    const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`)
    if (!response.ok) return { name, current, latest: 'unavailable', behind: false }
    const latest = Schema.decodeUnknownSync(RegistryInfo)(await response.json()).version
    return { name, current, latest, behind: current !== latest }
  })

const results = (await Promise.all(checks)).toSorted((a, b) => a.name.localeCompare(b.name))
const behind = results.filter((entry) => entry.behind)
for (const entry of behind) console.log(`${entry.name}: ${entry.current} -> ${entry.latest}`)
console.log(`Checked ${results.length} pinned npm packages (${behind.length} behind latest)`)
