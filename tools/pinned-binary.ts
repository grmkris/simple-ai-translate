import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export interface PinnedTarBinary {
  readonly name: string
  readonly version: string
  readonly url: string
  readonly expectedSha256: string
}

const cachedToolBinary = (tool: string, version: string, env: NodeJS.ProcessEnv = process.env): string => {
  const xdg = env['XDG_CACHE_HOME']
  const cache = xdg === undefined || xdg === '' ? path.join(os.homedir(), '.cache') : xdg
  return path.join(cache, 'simple-ai-translate-tools', tool, version, tool)
}

const sha256 = async (file: string): Promise<string> =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex')

const extractTarBinary = async (
  tool: string,
  archive: string,
  binaryName: string,
  destination: string,
): Promise<void> => {
  const stagingDir = `${destination}.${process.pid}.extract`
  await mkdir(stagingDir, { recursive: true })
  try {
    const child = Bun.spawn(['tar', '-xzf', archive, '-C', stagingDir, binaryName], {
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [stderr, exitCode] = await Promise.all([new Response(child.stderr).text(), child.exited])
    if (exitCode !== 0) throw new Error(`${tool}: tar extraction failed: ${stderr}`)
    await rename(path.join(stagingDir, binaryName), destination)
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
}

export const ensurePinnedTarBinary = async (
  spec: PinnedTarBinary,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> => {
  const binary = cachedToolBinary(spec.name, spec.version, env)
  if (existsSync(binary)) return binary
  const response = await fetch(spec.url)
  if (!response.ok) throw new Error(`${spec.name}: ${spec.url} answered ${response.status} ${response.statusText}`)
  await mkdir(path.dirname(binary), { recursive: true })
  const archive = `${binary}.${process.pid}.tar.gz`
  try {
    await writeFile(archive, new Uint8Array(await response.arrayBuffer()))
    const actual = await sha256(archive)
    if (actual !== spec.expectedSha256) {
      throw new Error(`${spec.name}: ${spec.url} has sha256 ${actual}, pin says ${spec.expectedSha256}`)
    }
    await extractTarBinary(spec.name, archive, spec.name, binary)
  } finally {
    await rm(archive, { force: true })
  }
  return binary
}
