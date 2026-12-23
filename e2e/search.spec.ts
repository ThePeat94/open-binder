import { expect, type Page, test } from '@playwright/test'

const search = (page: Page) => page.getByRole('textbox', { name: 'Karten suchen' })
const count = (page: Page, text: string) => page.getByRole('main').getByText(text, { exact: true })
const panel = (page: Page) => page.getByRole('region', { name: 'Kartendetails' })

test.beforeEach(async ({ page }) => {
  await page.route('https://cards.scryfall.io/**', (route) => route.abort())
})

test('finds cards with the search syntax and keeps the search in the link', async ({ page }) => {
  await page.goto('/')
  await search(page).fill('c:r mv<=2')
  await expect(count(page, '1 Karte')).toBeVisible()
  await expect(page.getByRole('button', { name: /Lightning Bolt/ })).toBeVisible()
  await page.reload()
  await expect(search(page)).toHaveValue('c:r mv<=2')
  await expect(count(page, '1 Karte')).toBeVisible()
})

test('explains a wrong search field', async ({ page }) => {
  await page.goto('/')
  await search(page).fill('farbe:rot')
  await expect(page.getByText('„farbe“ ist kein Suchfeld.')).toBeVisible()
})

test('filter panel and search bar stay in sync', async ({ page, isMobile }) => {
  await page.goto('/')
  if (isMobile) await page.getByRole('button', { name: 'Filter', exact: true }).click()
  const filters = page.getByRole('navigation', { name: 'Filter' })
  await filters.getByRole('button', { name: 'Rot' }).click()
  await filters.getByRole('button', { name: 'Grün' }).click()
  await expect(search(page)).toHaveValue('c:rg')
  await filters.getByText('Commander', { exact: true }).click()
  await expect(search(page)).toHaveValue('id:rg')
  await filters.getByRole('button', { name: 'Uncommon' }).click()
  await expect(search(page)).toHaveValue('id:rg r:uncommon')
  await search(page).fill('c:u')
  await expect(filters.getByRole('button', { name: 'Blau' })).toHaveAttribute('aria-pressed', 'true')
  await expect(filters.getByRole('button', { name: 'Rot' })).toHaveAttribute('aria-pressed', 'false')
  if (isMobile) {
    const show = filters.getByRole('button', { name: '1 Karte zeigen' })
    expect((await show.boundingBox())?.height).toBeGreaterThan(30)
    await show.click()
    await expect(page.getByRole('button', { name: /Delver of Secrets/ })).toBeVisible()
  }
})

test('opens a card, switches the printing and closes with the back button', async ({ page }) => {
  await page.goto('/karten?q=bolt')
  await page.getByRole('button', { name: /Lightning Bolt/ }).click()
  await expect(panel(page).getByRole('heading', { name: 'Lightning Bolt' })).toBeVisible()
  await expect(panel(page).getByText('2 Drucke')).toBeVisible()
  await panel(page)
    .getByRole('button', { name: /Limited Edition Alpha/ })
    .click()
  await expect(panel(page).getByRole('definition').first()).toHaveText(/412,50/)
  await page.goBack()
  await expect(panel(page)).toBeHidden()
  await expect(search(page)).toHaveValue('bolt')
})

test('loads more cards while scrolling', async ({ page }) => {
  await page.goto('/karten?q=zombie')
  await expect(count(page, '90 Karten')).toBeVisible()
  await expect(async () => {
    await page.mouse.wheel(0, 4000)
    await expect(page.locator('[data-card]')).toHaveCount(90, { timeout: 500 })
  }).toPass()
})

test('loads the card data on first start', async ({ page, isMobile }) => {
  await page.goto(`http://localhost:${isMobile ? 4613 : 4612}/`)
  await page.getByRole('button', { name: 'Alle Karten laden' }).click()
  await expect(page.getByText('Karten werden geladen: 40 %')).toBeVisible()
  await expect(count(page, '5 Karten')).toBeVisible()
})

test.describe('keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'phones have no keyboard')

  test('searches, changes the view and browses cards', async ({ page }) => {
    await page.goto('/')
    await expect(count(page, '95 Karten')).toBeVisible()
    await page.keyboard.press('/')
    await expect(search(page)).toBeFocused()
    await page.keyboard.type('-t:zombie')
    await page.keyboard.press('Enter')
    await expect(count(page, '5 Karten')).toBeVisible()
    await page.keyboard.press('v')
    await page.getByRole('row', { name: /Bloodbraid Elf/ }).click()
    await expect(panel(page).getByRole('heading', { name: 'Bloodbraid Elf' })).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(panel(page).getByRole('heading', { name: /Delver of Secrets/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
  })
})
