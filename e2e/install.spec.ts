import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildApp } from '../server/app.ts'
import { loadPhoneSetup } from '../server/phone.ts'
import { expect, search, test } from './fixtures.ts'

const webRoot = join(import.meta.dirname, '..', 'dist')

test.use({ serviceWorkers: 'allow' })

test('explains the installation and says what to do when the computer is off', async ({ page, db }) => {
  const app = buildApp({ db, webRoot })
  const address = await app.listen({ port: 0, host: '127.0.0.1' })
  await page.goto(`${address}/installieren`)
  await expect(page.getByRole('heading', { name: 'Als App installieren' })).toBeVisible()
  await expect(page.getByText(/App installieren|Installieren-Symbol/).last()).toBeVisible()
  await expect(page.getByText('Zertifikat laden')).toBeHidden()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await page.goto(address)
  await expect(search(page)).toBeVisible()

  await app.close()
  await page.goto(`${address}/sammlung`)
  await expect(page.getByRole('heading', { name: 'Dein Rechner ist nicht erreichbar' })).toBeVisible()
})

test('phones point to the installation until the hint is closed', async ({ page, isMobile }) => {
  await page.goto('/sammlung')
  const hint = page.getByRole('complementary', { name: 'Installation' })
  await expect(hint).toBeVisible({ visible: isMobile })
  if (!isMobile) return
  await hint.getByRole('link', { name: 'Installieren' }).click()
  await expect(page).toHaveURL(/\/installieren$/)
  await expect(hint).toBeHidden()
  await page.goBack()
  await hint.getByRole('button', { name: 'Hinweis schließen' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Sammlung' })).toBeVisible()
  await expect(hint).toBeHidden()
})

test.describe('while the phone does not trust the computer', () => {
  test.use({ ignoreHTTPSErrors: true })

  test('offers the certificate first', async ({ page, db }) => {
    await page.addInitScript(() => {
      navigator.serviceWorker.register = () =>
        Promise.reject(new DOMException('SSL certificate error', 'SecurityError'))
    })
    const directory = mkdtempSync(join(tmpdir(), 'deck-tracker-install-'))
    const { https, accessKey } = await loadPhoneSetup(directory, ['127.0.0.1'])
    const app = buildApp({ db, webRoot, https, accessKey })
    try {
      const address = await app.listen({ port: 0, host: '127.0.0.1' })
      await page.goto(`${address}/?key=${accessKey}`)
      await page.goto(`${address}/installieren`)
      const download = page.waitForEvent('download')
      await page.getByRole('link', { name: 'Zertifikat laden' }).click()
      expect((await download).suggestedFilename()).toBe('deck-tracker.crt')
    } finally {
      await app.close()
      rmSync(directory, { recursive: true })
    }
  })
})
