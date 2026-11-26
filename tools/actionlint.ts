import path from 'node:path'
import { ensurePinnedTarBinary } from './pinned-binary.ts'

const repoRoot = path.resolve(import.meta.dirname, '..')

const ACTIONLINT = {
  repository: 'rhysd/actionlint',
  version: '1.7.12',
  tag: 'v1.7.12',
  sha256: {
    linux_amd64: '8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8',
    darwin_arm64: 'aba9ced2dee8d27fecca3dc7feb1a7f9a52caefa1eb46f3271ea66b6e0e6953f',
  },
} as const

type ActionlintTarget = keyof typeof ACTIONLINT.sha256

const actionlintTarget = (platform: string = process.platform, arch: string = process.arch): ActionlintTarget => {
  if (platform === 'linux' && arch === 'x64') return 'linux_amd64'
  if (platform === 'darwin' && arch === 'arm64') return 'darwin_arm64'
  throw new Error(`actionlint: no pinned build for ${platform}-${arch}`)
}

const actionlintAssetUrl = (forTarget: ActionlintTarget): string =>
  `https://github.com/${ACTIONLINT.repository}/releases/download/${ACTIONLINT.tag}/actionlint_${ACTIONLINT.version}_${forTarget}.tar.gz`

if (import.meta.main) {
  const target = actionlintTarget()
  const binary = await ensurePinnedTarBinary({
    name: 'actionlint',
    version: ACTIONLINT.version,
    url: actionlintAssetUrl(target),
    expectedSha256: ACTIONLINT.sha256[target],
  })
  const child = Bun.spawn([binary, ...Bun.argv.slice(2)], {
    cwd: repoRoot,
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  })
  process.exit(await child.exited)
}
