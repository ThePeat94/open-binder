import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { test as base, expect, goTo, search } from './fixtures.ts'

const DOMAIN = 'cards.example.com'

const test = base.extend<{ accessKey: string }>({
  baseURL: async ({ app }, use) => use(app.address.replace('127.0.0.1', DOMAIN)),
  accessKey: async ({ app: _, dataDir }, use) => use((await readFile(join(dataDir, 'access-key.txt'), 'utf8')).trim()),
})

test.use({
  args: ['--hosted'],
  ignoreHTTPSErrors: true,
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH as string,
    args: [`--host-resolver-rules=MAP ${DOMAIN} 127.0.0.1`],
  },
})

/** Older links have the key where the server can see it. */
const LINKS = { 'the link': '/#key=', 'an older link': '/?key=' }

/** Everything in the browser that could still have the key. */
const memory = (page: Page) =>
  page.evaluate(() => JSON.stringify([location.href, history.state, { ...sessionStorage }, { ...localStorage }]))

const connectPage = (page: Page) => page.getByRole('heading', { name: 'Connect this device' })
const keyField = (page: Page) => page.getByRole('textbox', { name: 'Key' })
const connect = async (page: Page, key: string) => {
  await keyField(page).fill(key)
  await page.getByRole('button', { name: 'Connect' }).click()
}

test('a server on the internet asks for the key and never mentions the computer at home', async ({
  page,
  accessKey,
}) => {
  await page.goto('/cards')
  await expect(page.getByText('Enter the key that you were given.')).toBeVisible()
  await connect(page, accessKey)
  await expect(search(page)).toBeVisible()
  await expect(page).toHaveURL(/\/cards$/)
  await page.goto('/install')
  await expect(page.getByText('Your cards are on the server.')).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText(/computer|Wi-Fi|certificate|make phone/i)
  await page.goto('/offline.html')
  await expect(page.getByRole('heading', { name: 'The server cannot be reached' })).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText(/computer|Wi-Fi|make phone/i)
  const reloaded = page.waitForEvent('load')
  await page.getByRole('button', { name: 'Try again' }).click()
  await reloaded
})

for (const [name, link] of Object.entries(LINKS)) {
  test(`${name} connects a device and leaves no trace of the key`, async ({ page, accessKey, baseURL }) => {
    await page.route('**/api/connection', async (route) => {
      expect(page.url()).toBe(`${baseURL}/`)
      await route.continue()
    })
    await page.goto(link + accessKey)
    await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
    expect(page.url()).toBe(`${baseURL}/`)
    await goTo(page, 'Decks')
    await expect(page).toHaveURL(/\/decks$/)
    expect(await memory(page)).not.toContain(accessKey)
    await page.goBack()
    await expect(page).toHaveURL(`${baseURL}/`)
    expect(await page.goBack()).toBeNull()
    expect(page.url()).toBe('about:blank')

    await page.goto('/decks')
    await expect(page.getByRole('button', { name: 'Create deck' }).first()).toBeVisible()
    const [cookie] = await page.context().cookies()
    expect(cookie).toMatchObject({ name: 'deck_tracker_key', httpOnly: true, secure: true, sameSite: 'Lax' })
  })
}

test('the link also connects a device that already shows the app', async ({ page, accessKey, baseURL }) => {
  await page.goto('/')
  await expect(connectPage(page)).toBeVisible()
  await page.goto(`/#key=${accessKey}`)
  await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
  expect(page.url()).toBe(`${baseURL}/`)
  await page.goto(`/#key=${accessKey}`)
  await expect(page).toHaveURL(`${baseURL}/`)
  await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
  expect(await memory(page)).not.toContain(accessKey)
})

test('a wrong key changes nothing, typed or in the link', async ({ page, accessKey, baseURL }) => {
  await page.goto('/#key=WRONG')
  await expect(page.getByText('This key is not correct.')).toBeVisible()
  expect(page.url()).toBe(`${baseURL}/`)
  expect(await memory(page)).not.toContain('WRONG')
  await page.reload()
  await expect(connectPage(page)).toBeVisible()
  await expect(page.getByText('This key is not correct.')).toBeHidden()
  await connect(page, 'WRONG')
  await expect(page.getByText('This key is not correct.')).toBeVisible()
  await connect(page, accessKey.toLowerCase())
  await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
})

test('a connected device stays connected until the server has a new key', async ({ page, accessKey }) => {
  await page.goto(`/?key=${accessKey}`)
  await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
  await page.goto('/?key=WRONG')
  await expect(page.getByRole('link', { name: 'Scan cards' })).toBeVisible()
  await expect(connectPage(page)).toBeHidden()

  await page.context().clearCookies()
  await page.goto('/decks')
  await expect(connectPage(page)).toBeVisible()
  await connect(page, accessKey)
  await expect(page.getByRole('button', { name: 'Create deck' }).first()).toBeVisible()
})

test('asks for the key in German', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('locale', 'de'))
  await page.goto('/?key=WRONG')
  await expect(page.getByRole('heading', { name: 'Dieses Gerät verbinden' })).toBeVisible()
  await expect(page.getByText('Gib den Schlüssel ein, den du bekommen hast.')).toBeVisible()
  await expect(page.getByText('Dieser Schlüssel stimmt nicht.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Verbinden' })).toBeVisible()
})
