import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildApp } from '../server/app.ts'
import { loadPhoneSetup } from '../server/phone.ts'
import { expect, search, test } from './fixtures.ts'

const DOMAIN = 'karten.example.de'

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
    await page.goto(`https://${DOMAIN}:${port}/karten`)
    await expect(page.getByText('Gib den Schlüssel ein, den du bekommen hast.')).toBeVisible()
    await page.getByRole('textbox', { name: 'Schlüssel' }).fill(accessKey)
    await page.getByRole('button', { name: 'Verbinden' }).click()
    await expect(search(page)).toBeVisible()
    await page.goto(`https://${DOMAIN}:${port}/installieren`)
    await expect(page.getByText('Deine Karten liegen auf dem Server.')).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/Rechner|WLAN|Zertifikat|npm run/)
    await page.goto(`https://${DOMAIN}:${port}/offline.html`)
    await expect(page.getByRole('heading', { name: 'Der Server ist nicht erreichbar' })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText(/Rechner|WLAN|npm run/)
  } finally {
    await app.close()
    rmSync(directory, { recursive: true })
  }
})
