#!/usr/bin/env bun
import { existsSync } from 'node:fs'
import path from 'node:path'
import { spawnCapture } from './spawn-capture.ts'

interface WorktreeEntry {
  readonly path: string
  readonly head: string
  readonly branch?: string
  readonly detached: boolean
  readonly bare: boolean
  readonly locked: boolean
  readonly prunable: boolean
}

interface WorktreeStatus {
  readonly entry: WorktreeEntry
  readonly isMain: boolean
  readonly exists: boolean
  readonly dirtyCount: number
  readonly merged: boolean
}

function parseBlock(block: string): WorktreeEntry | undefined {
  let wtPath = ''
  let head = ''
  let branch: string | undefined
  let detached = false
  let bare = false
  let locked = false
  let prunable = false
  for (const line of block.split('\n')) {
    if (line.startsWith('worktree ')) wtPath = line.slice('worktree '.length)
    else if (line.startsWith('HEAD ')) head = line.slice('HEAD '.length)
    else if (line.startsWith('branch refs/heads/')) branch = line.slice('branch refs/heads/'.length)
    else if (line === 'detached') detached = true
    else if (line === 'bare') bare = true
    else if (line === 'locked' || line.startsWith('locked ')) locked = true
    else if (line.startsWith('prunable')) prunable = true
  }
  if (wtPath.length === 0) return undefined
  return {
    path: wtPath,
    head,
    ...(branch === undefined ? {} : { branch }),
    detached,
    bare,
    locked,
    prunable,
  }
}

function parseWorktreeList(porcelain: string): WorktreeEntry[] {
  const blocks = porcelain
    .trim()
    .split(/\n\n+/u)
    .filter((block) => block.trim().length > 0)
  const entries: WorktreeEntry[] = []
  for (const block of blocks) {
    const entry = parseBlock(block)
    if (entry !== undefined) entries.push(entry)
  }
  return entries
}

function planWorktreePrune(statuses: readonly WorktreeStatus[]) {
  const remove: WorktreeStatus[] = []
  const keep: { status: WorktreeStatus; reason: string }[] = []
  for (const status of statuses) {
    if (status.isMain || status.entry.bare) keep.push({ status, reason: 'main worktree' })
    else if (status.entry.locked) keep.push({ status, reason: 'locked' })
    else if (!status.exists || status.entry.prunable) keep.push({ status, reason: 'missing (run git worktree prune)' })
    else if (status.dirtyCount > 0) keep.push({ status, reason: `dirty (${status.dirtyCount} changes)` })
    else if (!status.merged) keep.push({ status, reason: 'unmerged commits' })
    else remove.push(status)
  }
  return { remove, keep }
}

const execGit = (cwd: string, args: readonly string[]) => spawnCapture(['git', ...args], { cwd })

async function inspectWorktree(
  repoRoot: string,
  targetRef: string,
  entry: WorktreeEntry,
  isMain: boolean,
): Promise<WorktreeStatus> {
  const exists = existsSync(entry.path)
  if (isMain || !exists || entry.bare || entry.locked || entry.prunable) {
    return { entry, isMain, exists, dirtyCount: 0, merged: false }
  }
  const statusRes = await execGit(entry.path, ['status', '--porcelain'])
  const dirtyLines = statusRes.stdout.split('\n').filter((line) => line.length > 0)
  const mergedRes =
    entry.head.length > 0
      ? await execGit(repoRoot, ['merge-base', '--is-ancestor', entry.head, targetRef])
      : { exitCode: 1, stdout: '', stderr: '' }
  return {
    entry,
    isMain,
    exists,
    dirtyCount: statusRes.exitCode === 0 ? dirtyLines.length : 1,
    merged: mergedRes.exitCode === 0,
  }
}

function parseCliArgs(args: readonly string[]) {
  const apply = args.includes('--apply')
  const targetIdx = args.indexOf('--target')
  const targetRef = targetIdx === -1 ? 'HEAD' : (args[targetIdx + 1] ?? '')
  const invalid = args.some((arg) => arg !== '--apply' && arg !== '--target' && args[targetIdx + 1] !== arg)
  if (invalid || targetRef.length === 0) {
    throw new Error('usage: bun tools/prune-worktrees.ts [--apply] [--target <ref>]')
  }
  return { apply, targetRef }
}

async function removeWorktree(root: string, item: WorktreeStatus): Promise<void> {
  const removed = await execGit(root, ['worktree', 'remove', item.entry.path])
  if (removed.exitCode !== 0) {
    throw new Error(`git worktree remove ${item.entry.path} failed: ${removed.stderr}`)
  }
  if (item.entry.branch === undefined) return
  const deleted = await execGit(root, ['branch', '-d', item.entry.branch])
  if (deleted.exitCode === 0) process.stdout.write(`deleted merged branch ${item.entry.branch}\n`)
}

async function main(): Promise<void> {
  const root = path.resolve(new URL('../', import.meta.url).pathname)
  const { apply, targetRef } = parseCliArgs(Bun.argv.slice(2))
  const listed = await execGit(root, ['worktree', 'list', '--porcelain'])
  if (listed.exitCode !== 0) throw new Error(`git worktree list failed: ${listed.stderr}`)
  const entries = parseWorktreeList(listed.stdout)
  const statuses = await Promise.all(
    entries.map((entry, index) => inspectWorktree(root, targetRef, entry, index === 0)),
  )
  const plan = planWorktreePrune(statuses)
  for (const item of plan.keep) {
    if (!item.status.isMain) process.stdout.write(`keep   ${item.status.entry.path} (${item.reason})\n`)
  }
  for (const item of plan.remove) {
    const label = item.entry.branch ?? item.entry.head.slice(0, 9)
    process.stdout.write(`${apply ? 'remove' : 'would remove'} ${item.entry.path} [${label}]\n`)
    if (apply) await removeWorktree(root, item)
  }
  const keptCount = plan.keep.length - 1
  const summary = apply
    ? `prune complete: removed ${plan.remove.length}, kept ${keptCount}\n`
    : `dry run: would remove ${plan.remove.length}, keep ${keptCount}; pass --apply to remove\n`
  process.stdout.write(summary)
}

if (import.meta.main) await main()
