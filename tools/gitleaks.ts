import { existsSync } from 'node:fs'
import path from 'node:path'
import { ensurePinnedTarBinary } from './pinned-binary.ts'

const repoRoot = path.resolve(import.meta.dirname, '..')

const GITLEAKS = {
  repository: 'gitleaks/gitleaks',
  version: '8.30.1',
  tag: 'v8.30.1',
  sha256: {
    linux_x64: '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb',
    darwin_arm64: 'b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5',
  },
} as const

type GitleaksTarget = keyof typeof GITLEAKS.sha256

const gitleaksTarget = (platform: string = process.platform, arch: string = process.arch): GitleaksTarget => {
  if (platform === 'linux' && arch === 'x64') return 'linux_x64'
  if (platform === 'darwin' && arch === 'arm64') return 'darwin_arm64'
  throw new Error(`gitleaks: no pinned build for ${platform}-${arch}`)
}

const gitleaksAssetUrl = (forTarget: GitleaksTarget): string =>
  `https://github.com/${GITLEAKS.repository}/releases/download/${GITLEAKS.tag}/gitleaks_${GITLEAKS.version}_${forTarget}.tar.gz`

const gitExit = async (args: readonly string[]): Promise<{ exitCode: number; stdout: string }> => {
  const child = Bun.spawn(['git', ...args], { cwd: repoRoot, stdout: 'pipe', stderr: 'pipe' })
  const [stdout, exitCode] = await Promise.all([new Response(child.stdout).text(), child.exited])
  return { exitCode, stdout: stdout.trim() }
}

const resolveDiffLogOpts = async (): Promise<string | undefined> => {
  const hasHead = (await gitExit(['rev-parse', '--verify', 'HEAD'])).exitCode === 0
  if (!hasHead) return undefined
  const hasOriginDev = (await gitExit(['rev-parse', '--verify', 'origin/dev'])).exitCode === 0
  if (hasOriginDev) {
    const ahead = await gitExit(['rev-list', '--count', 'origin/dev..HEAD'])
    if (ahead.exitCode === 0 && Number(ahead.stdout) > 0) return 'origin/dev..HEAD'
  }
  const hasParent = (await gitExit(['rev-parse', '--verify', 'HEAD~1'])).exitCode === 0
  return hasParent ? 'HEAD~1..HEAD' : '-n 1'
}

const runGitleaks = async (binary: string, args: readonly string[]): Promise<number> => {
  const configArgs = existsSync(path.join(repoRoot, '.gitleaks.toml'))
    ? ['--config', path.join(repoRoot, '.gitleaks.toml')]
    : []
  const child = Bun.spawn([binary, ...args, ...configArgs], {
    cwd: repoRoot,
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  })
  return child.exited
}

if (import.meta.main) {
  const target = gitleaksTarget()
  const binary = await ensurePinnedTarBinary({
    name: 'gitleaks',
    version: GITLEAKS.version,
    url: gitleaksAssetUrl(target),
    expectedSha256: GITLEAKS.sha256[target],
  })
  const args = Bun.argv.slice(2)
  if (args.includes('--history')) {
    process.exit(await runGitleaks(binary, ['git', '--no-banner', '--redact', '.']))
  }
  const logOpts = await resolveDiffLogOpts()
  if (logOpts !== undefined) {
    const gitCode = await runGitleaks(binary, ['git', '--no-banner', '--redact', `--log-opts=${logOpts}`, '.'])
    if (gitCode !== 0) process.exit(gitCode)
  }
  const stagedCode = await runGitleaks(binary, ['git', '--no-banner', '--redact', '--staged', '.'])
  process.exit(stagedCode)
}
