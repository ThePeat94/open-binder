import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './fixtures.ts'

test.use({ serviceWorkers: 'allow' })

test('explains the installation and says what to do when the computer is off', async ({ page, app }) => {
  await page.goto('/install')
  await expect(page.getByRole('heading', { name: 'Install as an app' })).toBeVisible()
  await expect(page.getByText(/Install app|install icon/).last()).toBeVisible()
  await expect(page.getByText('Download certificate')).toBeHidden()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()

  await app.stop()
  await page.goto('/collections')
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
  test.use({ ignoreHTTPSErrors: true, args: ['--phone'] })

  test('offers the certificate first', async ({ page, app, dataDir }) => {
    await page.addInitScript(() => {
      navigator.serviceWorker.register = () =>
        Promise.reject(new DOMException('SSL certificate error', 'SecurityError'))
    })
    const accessKey = await readFile(join(dataDir, 'phone', 'access-key.txt'), 'utf8')
    await page.goto(`${app.phoneAddress}/?key=${accessKey.trim()}`)
    await page.goto(`${app.phoneAddress}/install`)
    const download = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Download certificate' }).click()
    expect((await download).suggestedFilename()).toBe('deck-tracker.crt')
  })
})
