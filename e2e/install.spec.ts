import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildApp } from '../server/app.ts'
import { loadPhoneSetup } from '../server/phone.ts'
import { expect, test } from './fixtures.ts'

const webRoot = join(import.meta.dirname, '..', 'dist')

test.use({ serviceWorkers: 'allow' })

test('explains the installation and says what to do when the computer is off', async ({ page, db }) => {
  const app = buildApp({ db, webRoot })
  const address = await app.listen({ port: 0, host: '127.0.0.1' })
  await page.goto(`${address}/install`)
  await expect(page.getByRole('heading', { name: 'Install as an app' })).toBeVisible()
  await expect(page.getByText(/Install app|install icon/).last()).toBeVisible()
  await expect(page.getByText('Download certificate')).toBeHidden()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await page.goto(address)
  await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()

  await app.close()
  await page.goto(`${address}/collections`)
  await expect(page.getByRole('heading', { name: 'Your computer cannot be reached' })).toBeVisible()
})

test('phones point to the installation until the hint is closed', async ({ page, isMobile }) => {
  await page.goto('/')
  const hint = page.getByRole('complementary', { name: 'Installation' })
  await expect(hint).toBeVisible({ visible: isMobile })
  if (!isMobile) return
  await hint.getByRole('link', { name: 'Install' }).click()
  await expect(page).toHaveURL(/\/install$/)
  await expect(hint).toBeHidden()
  await page.goBack()
  await hint.getByRole('button', { name: 'Close hint' }).click()
  await page.reload()
  await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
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
      await page.goto(`${address}/install`)
      const download = page.waitForEvent('download')
      await page.getByRole('link', { name: 'Download certificate' }).click()
      expect((await download).suggestedFilename()).toBe('deck-tracker.crt')
    } finally {
      await app.close()
      rmSync(directory, { recursive: true })
    }
  })
})
