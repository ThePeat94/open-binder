import { defineConfig, devices } from '@playwright/test'

const launchOptions = { executablePath: process.env.CHROMIUM_PATH }

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'data/test-results',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4611', locale: 'de-DE' },
  webServer: { command: 'vite build && node e2e/server.ts', url: 'http://localhost:4613', reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions } },
    { name: 'phone', use: { ...devices['Pixel 7'], launchOptions } },
  ],
})
