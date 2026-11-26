import { DevToolsVite } from '@effect/ui-devtools/node'
import { defineConfig } from 'vite'
import { zyzz } from 'zyzz/vite'

export default defineConfig(({ command }) => ({
  build: {
    manifest: true,
    cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'],
  },
  plugins: [zyzz(), ...(command === 'serve' ? [DevToolsVite.plugin({ dispatch: true })] : [])],
}))
