import { dirname, join } from 'node:path'

const root = dirname(import.meta.dir)
const escapeRegex = (value: string): string => value.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`)
const vitestRoots = ['apps', 'packages', 'tools'].map((dir) => escapeRegex(join(root, dir)))
const filter = new RegExp(`^(${vitestRoots.join('|')})/.*(?<!\\.native)\\.(test|spec)\\.[cm]?[jt]sx?$`, 'u')

Bun.plugin({
  name: 'repo-vitest-guard',
  setup(build) {
    build.onLoad({ filter }, (args) => {
      const file = args.path.slice(root.length + 1)
      console.error(
        `\n${file} belongs to a Vitest suite; \`bun test\` is only for *.native.test.ts.\n` +
          'Run `bun run test:unit` or `bunx vitest run <file>` instead.\n',
      )
      process.exit(1)
    })
  },
})
