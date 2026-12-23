import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const apiPort = process.env.PORT ?? '4600'

export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true, target: ['chrome123', 'firefox121', 'safari17.5'] },
  server: { port: 4601, proxy: { '/api': `http://127.0.0.1:${apiPort}` } },
  test: { root: '.', include: ['{server,shared,web}/**/*.test.ts'] },
})
