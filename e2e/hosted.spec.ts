import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildApp } from '../server/app.ts'
import { loadPhoneSetup } from '../server/phone.ts'
import { expect, test } from './fixtures.ts'

const DOMAIN = 'cards.example.com'

test.use({
  ignoreHTTPSErrors: true,
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH as string,
    args: [`--host-resolver-rules=MAP ${DOMAIN} 127.0.0.1`],
  },
})

test('a server on the internet asks for the key and never mentions the computer at home', async ({ page, db }) => {
  const directory = mkdtempSync(join(tmpdir(), 'deck-tracker-hosted-'))
  const { https, accessKey } = await loadPhoneSetup(directory, [])
  const webRoot = join(import.meta.dirname, '..', 'dist')
  const app = buildApp({ db, webRoot, https, accessKey, isHosted: true })
  try {
    const { port } = new URL(await app.listen({ port: 0, host: '127.0.0.1' }))
    await page.goto(`https://${DOMAIN}:${port}/cards`)
    await expect(page.getByText('Enter the key that you were given.')).toBeVisible()
    await page.getByRole('textbox', { name: 'Key' }).fill(accessKey)
    await page.getByRole('button', { name: 'Connect' }).click()
    await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
    await page.goto(`https://${DOMAIN}:${port}/install`)
    await expect(page.getByText('Your cards are on the server.')).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/computer|Wi-Fi|certificate|npm run/i)
    await page.goto(`https://${DOMAIN}:${port}/offline.html`)
    await expect(page.getByRole('heading', { name: 'The server cannot be reached' })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/computer|Wi-Fi|npm run/i)
  } finally {
    await app.close()
    rmSync(directory, { recursive: true })
  }
})
