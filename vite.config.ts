import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const apiPort = process.env.PORT ?? '4600'

/** mana-font brings a second font along, which the app does not use and which comes without a license. */
const withoutMPlantin = {
  name: 'without-mplantin',
  enforce: 'pre' as const,
  transform: {
    filter: { id: /mana-font\/css\/mana\.css$/ },
    handler: (css: string) => css.replace(/@font-face \{[^}]*"MPlantin"[^}]*\}/, ''),
  },
}

export default defineConfig({
  root: 'web',
  plugins: [react(), withoutMPlantin],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: ['chrome123', 'firefox121', 'safari17.5'],
    license: { fileName: 'licenses.md' },
  },
  server: { port: 4601, proxy: { '/api': `http://127.0.0.1:${apiPort}` } },
  test: { root: '.', include: ['{server,shared,web}/**/*.test.ts'] },
})
