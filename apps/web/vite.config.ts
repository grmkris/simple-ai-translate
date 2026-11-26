import { DevToolsVite } from '@effect/ui-devtools/node'
import { defineConfig } from 'vite'
import { zyzz } from 'zyzz/vite'

const apiPort = process.env['API_PORT'] ?? '4775'

export default defineConfig(({ command }) => ({
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: false,
      },
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    manifest: true,
    cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'],
  },
  plugins: [zyzz(), ...(command === 'serve' ? [DevToolsVite.plugin({ dispatch: true })] : [])],
}))
