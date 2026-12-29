import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { ocrFiles } from './src/ocrFiles.ts'

const proxy = { '/api': 'http://127.0.0.1:4602' }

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
  plugins: [react(), withoutMPlantin, ocrFiles()],
  build: {
    target: ['chrome123', 'firefox121', 'safari17.5'],
    license: { fileName: 'licenses.md' },
  },
  server: { port: 4601, proxy },
  preview: { port: 4600, strictPort: true, proxy, headers: { 'X-Frame-Options': 'DENY' } },
  // Some tests start a server or look for cards in pictures, which takes long on a busy computer.
  test: { include: ['src/**/*.test.ts'], testTimeout: 30_000 },
})
