import path from 'node:path'

const repoRoot = path.resolve(import.meta.dirname, '..')

interface CheckLane {
  readonly name: string
  readonly steps: ReadonlyArray<string>
}

const buildCheckLanes = (withUnit: boolean): ReadonlyArray<CheckLane> => [
  {
    name: 'lint-checks',
    steps: [
      'format:check',
      'agents:check',
      'lint:workflows',
      'lint:secrets',
      'vendor:check',
      'graph:check',
      'suppressions:check',
      'canaries:check',
      'lint',
    ],
  },
  {
    name: 'build-checks',
    steps: [
      'build',
      'bundle:check',
      'typecheck',
      'unused:check',
      'unused:production',
      'duplicates:check',
      ...(withUnit ? ['test:unit'] : []),
    ],
  },
]

interface StepResult {
  readonly lane: string
  readonly step: string
  readonly exitCode: number
  readonly ms: number
  readonly output: string
}

const runStep = async (lane: string, step: string): Promise<StepResult> => {
  const started = performance.now()
  const child = Bun.spawn(['bun', 'run', step], {
    cwd: repoRoot,
    stdout: 'pipe',
    stderr: 'pipe',
    env: { ...process.env, FORCE_COLOR: '0' },
  })
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  const ms = Math.round(performance.now() - started)
  const status = exitCode === 0 ? 'ok' : 'FAIL'
  console.log(`[${status}] ${lane}/${step} (${(ms / 1000).toFixed(1)}s)`)
  return { lane, step, exitCode, ms, output: `${stdout}${stderr}`.trim() }
}

const runLane = async (lane: CheckLane): Promise<ReadonlyArray<StepResult>> => {
  const results: StepResult[] = []
  for (const step of lane.steps) {
    const result = await runStep(lane.name, step)
    results.push(result)
    if (result.exitCode !== 0) break
  }
  return results
}

const main = async (): Promise<void> => {
  const withUnit = Bun.argv.includes('--with-unit')
  const lanes = buildCheckLanes(withUnit)
  const started = performance.now()
  const laneResults = await Promise.all(lanes.map(runLane))
  const results = laneResults.flat()
  const failed = results.filter((result) => result.exitCode !== 0)
  const totalSec = ((performance.now() - started) / 1000).toFixed(1)
  if (failed.length > 0) {
    for (const item of failed) {
      console.error(`\n=== FAILED: ${item.lane}/${item.step} (exit ${item.exitCode}) ===`)
      if (item.output.length > 0) console.error(item.output)
    }
    console.error(`\ncheck:static${withUnit ? ' + unit' : ''} failed (${failed.length} failed in ${totalSec}s)`)
    process.exit(1)
  }
  console.log(`\ncheck:static${withUnit ? ' + unit' : ''}: ${results.length} steps passed in ${totalSec}s`)
}

if (import.meta.main) await main()
