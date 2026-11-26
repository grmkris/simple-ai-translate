import path from 'node:path'

const repoRoot = path.resolve(import.meta.dirname, '..')

const api = Bun.spawn(['bun', 'packages/server/src/Main.ts'], {
  cwd: repoRoot,
  stdin: 'inherit',
  stdout: 'inherit',
  stderr: 'inherit',
})

const web = Bun.spawn(['bun', 'run', '--cwd', 'apps/web', 'dev'], {
  cwd: repoRoot,
  stdin: 'inherit',
  stdout: 'inherit',
  stderr: 'inherit',
})

const stop = () => {
  api.kill()
  web.kill()
}

process.on('SIGINT', stop)
process.on('SIGTERM', stop)

const code = await Promise.race([api.exited, web.exited])
stop()
process.exit(code)
