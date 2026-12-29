import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { startEncrypted } from './encrypted.ts'
import { expect, test } from './fixtures.ts'

const DOMAIN = 'cards.example.com'

test.use({
  args: ['--hosted'],
  ignoreHTTPSErrors: true,
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH as string,
    args: [`--host-resolver-rules=MAP ${DOMAIN} 127.0.0.1`],
  },
})

test('a server on the internet asks for the key and never mentions the computer at home', async ({
  page,
  app,
  dataDir,
}) => {
  const accessKey = await readFile(join(dataDir, 'access-key.txt'), 'utf8')
  const { port, stop } = await startEncrypted(app.address, dataDir)
  try {
    await page.goto(`https://${DOMAIN}:${port}/cards`)
    await expect(page.getByText('Enter the key that you were given.')).toBeVisible()
    await page.getByRole('textbox', { name: 'Key' }).fill(accessKey.trim())
    await page.getByRole('button', { name: 'Connect' }).click()
    await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
    await page.goto(`https://${DOMAIN}:${port}/install`)
    await expect(page.getByText('Your cards are on the server.')).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/computer|Wi-Fi|certificate|npm run/i)
    await page.goto(`https://${DOMAIN}:${port}/offline.html`)
    await expect(page.getByRole('heading', { name: 'The server cannot be reached' })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/computer|Wi-Fi|npm run/i)
  } finally {
    stop()
  }
})
