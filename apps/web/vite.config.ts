import { DevToolsVite } from '@effect/ui-devtools/node'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

const apiPort = process.env['API_PORT'] ?? '4775'

const omitBundledOrtWasm = (): Plugin => ({
  name: 'omit-bundled-ort-wasm',
  generateBundle(_options, bundle) {
    for (const fileName of Object.keys(bundle)) {
      if (fileName.includes('ort-wasm-simd-threaded') && fileName.endsWith('.wasm')) {
        delete bundle[fileName]
      }
    }
  },
})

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
    plugins: () => [omitBundledOrtWasm()],
  },
  build: {
    manifest: true,
    cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'],
  },
  plugins: [
    tailwindcss(),
    omitBundledOrtWasm(),
    ...(command === 'serve' ? [DevToolsVite.plugin({ dispatch: true })] : []),
  ],
}))
