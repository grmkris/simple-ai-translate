import type { KnipConfig } from 'knip'

export default {
  workspaces: {
    '.': {
      entry: [
        'alchemy.run.ts!',
        'tools/claude-post-edit-format.ts!',
        'tools/oxlint/*.ts!',
        'tools/lint-effect-boundaries.ts!',
        'tools/lint-test-sleep-allowlist.ts!',
        'tools/**/*.test.ts',
        '*.config.ts',
      ],
      project: ['tools/**/*.ts', '*.ts'],
      ignoreDependencies: [
        '@effect/language-service',
        '@effect/tsgo',
        '@effect/ui',
        '@effect/ui-devtools',
        '@effect/ui-kit',
      ],
    },
    'apps/web': {
      entry: [
        'src/entry.server.ts!',
        'src/chat/fastTranslate.worker.ts!',
        'src/chat/localLlm.worker.ts!',
        'src/tts/kokoro.worker.ts!',
        'src/tts/piper.worker.ts!',
        'src/voice/whisper.worker.ts!',
        'test/**/*.test.ts',
      ],
      project: ['src/**/*.ts!', 'test/**/*.ts'],
      ignoreDependencies: ['tailwindcss'],
      ignoreExportsUsedInFile: true,
    },
    'packages/protocol': {
      project: ['src/**/*.ts!', 'test/**/*.ts'],
    },
    'packages/server': {
      entry: ['test/**/*.test.ts'],
      project: ['src/**/*.ts!', 'test/**/*.ts'],
    },
  },
  ignore: ['tools/oxlint/anti-slop/**'],
} satisfies KnipConfig
