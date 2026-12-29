import { defineConfig, devices } from '@playwright/test'

const launchOptions = { executablePath: process.env.CHROMIUM_PATH }

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/setup.ts',
  outputDir: 'data/test-results',
  fullyParallel: true,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: { locale: 'en-GB', actionTimeout: 10_000, serviceWorkers: 'block' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions } },
    { name: 'phone', use: { ...devices['Pixel 7'], launchOptions } },
  ],
})
