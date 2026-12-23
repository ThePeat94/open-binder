import { defineConfig, devices } from '@playwright/test'

const launchOptions = { executablePath: process.env.CHROMIUM_PATH }

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'data/test-results',
  fullyParallel: true,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: { locale: 'de-DE', actionTimeout: 10_000, serviceWorkers: 'block' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions } },
    { name: 'phone', use: { ...devices['Pixel 7'], launchOptions } },
  ],
})
