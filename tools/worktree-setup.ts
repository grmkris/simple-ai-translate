#!/usr/bin/env bun
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm } from 'node:fs/promises'
import path from 'node:path'

const root = new URL('../', import.meta.url).pathname
const started = performance.now()
const DEFAULT_BASE_ROOT = '/srv/cache/worktrees/simple-ai-translate/_base'

async function run(label: string, command: readonly string[]): Promise<void> {
  const at = performance.now()
  process.stdout.write(`setup: ${label}\n`)
  const child = Bun.spawn([...command], {
    cwd: root,
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  })
  const exit = await child.exited
  if (exit !== 0) throw new Error(`${label} failed (exit ${exit})`)
  process.stdout.write(`setup: ${label} done in ${((performance.now() - at) / 1000).toFixed(1)}s\n`)
}

async function lockKey(): Promise<string> {
  const hash = createHash('sha256')
  hash.update(await readFile(path.join(root, 'bun.lock')))
  const patchesDir = path.join(root, 'patches')
  if (existsSync(patchesDir)) {
    const names = (await readdir(patchesDir)).toSorted()
    for (const name of names) {
      hash.update(name)
      hash.update(await readFile(path.join(patchesDir, name)))
    }
  }
  return hash.digest('hex').slice(0, 16)
}

async function workspaceNodeModulePaths(base: string): Promise<string[]> {
  const found: string[] = []
  if (existsSync(path.join(base, 'node_modules'))) found.push('node_modules')
  for (const group of ['apps', 'packages']) {
    const groupDir = path.join(base, group)
    if (!existsSync(groupDir)) continue
    for (const entry of await readdir(groupDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const rel = path.join(group, entry.name, 'node_modules')
      if (existsSync(path.join(base, rel))) found.push(rel)
    }
  }
  return found
}

async function copyTree(from: string, to: string): Promise<void> {
  await mkdir(path.dirname(to), { recursive: true })
  const child = Bun.spawn(['cp', '-a', '--reflink=auto', from, to], {
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  })
  const exit = await child.exited
  if (exit !== 0) throw new Error(`cp --reflink=auto ${from} -> ${to} failed (exit ${exit})`)
}

async function seedFromSnapshot(snapshotDir: string): Promise<boolean> {
  if (!existsSync(path.join(snapshotDir, 'node_modules'))) return false
  const at = performance.now()
  process.stdout.write(`setup: reflink node_modules from ${snapshotDir}\n`)
  for (const rel of await workspaceNodeModulePaths(snapshotDir)) {
    const dst = path.join(root, rel)
    if (existsSync(dst)) await rm(dst, { recursive: true, force: true })
    await copyTree(path.join(snapshotDir, rel), dst)
  }
  process.stdout.write(`setup: reflink node_modules done in ${((performance.now() - at) / 1000).toFixed(1)}s\n`)
  return true
}

async function saveSnapshot(baseDir: string, key: string): Promise<void> {
  const snapshotDir = path.join(baseDir, key)
  if (existsSync(path.join(snapshotDir, 'node_modules'))) return
  const staging = `${snapshotDir}.${process.pid}.tmp`
  await mkdir(staging, { recursive: true })
  try {
    for (const rel of await workspaceNodeModulePaths(root)) {
      await copyTree(path.join(root, rel), path.join(staging, rel))
    }
    await rename(staging, snapshotDir)
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    if (!existsSync(path.join(snapshotDir, 'node_modules'))) throw error
  }
  for (const entry of await readdir(baseDir)) {
    if (entry !== key && !entry.endsWith('.tmp')) {
      await rm(path.join(baseDir, entry), { recursive: true, force: true })
    }
  }
}

async function installDependencies(): Promise<void> {
  const envBase = Bun.env['WORKTREE_BASE']
  const useBase =
    envBase !== undefined && envBase !== '' ? envBase : root.startsWith('/srv/cache/') ? DEFAULT_BASE_ROOT : undefined
  if (useBase !== undefined) {
    const key = await lockKey()
    const snapshotDir = path.join(useBase, key)
    if (await seedFromSnapshot(snapshotDir)) return
    await run('install dependencies', ['bun', 'install', '--frozen-lockfile'])
    await saveSnapshot(useBase, key)
    return
  }
  await run('install dependencies', ['bun', 'install', '--frozen-lockfile'])
}

await installDependencies()
process.stdout.write(`setup: complete in ${((performance.now() - started) / 1000).toFixed(1)}s\n`)
