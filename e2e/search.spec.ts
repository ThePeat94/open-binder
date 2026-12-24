import { openDb } from '../server/db.ts'
import { insertCards, sampleCards, scryfallCard } from '../server/testing/cards.ts'
import type { ImportStatus } from '../shared/api.ts'
import { expect, inMain, panel, search, test } from './fixtures.ts'

test('finds cards with the search syntax and keeps the search in the link', async ({ page }) => {
  await page.goto('/')
  await search(page).fill('c:r mv<=2')
  await expect(inMain(page, '1 Karte')).toBeVisible()
  await expect(page.getByRole('button', { name: /Lightning Bolt/ })).toBeVisible()
  await page.reload()
  await expect(search(page)).toHaveValue('c:r mv<=2')
  await expect(inMain(page, '1 Karte')).toBeVisible()
})

test('explains a wrong search field', async ({ page }) => {
  await page.goto('/')
  await search(page).fill('farbe:rot')
  await expect(page.getByText('„farbe“ ist kein Suchfeld.')).toBeVisible()
})

test('filter panel and search bar stay in sync', async ({ page, isMobile }) => {
  await page.goto('/')
  if (isMobile) await page.getByRole('button', { name: 'Filter', exact: true }).click()
  const filters = page.getByRole('region', { name: 'Filter' })
  await filters.getByRole('button', { name: 'Rot' }).click()
  await filters.getByRole('button', { name: 'Grün' }).click()
  await expect(search(page)).toHaveValue('c:rg')
  await filters.getByText('Commander', { exact: true }).click()
  await expect(search(page)).toHaveValue('id:rg')
  await filters.getByRole('button', { name: 'Uncommon' }).click()
  await expect(search(page)).toHaveValue('id:rg r:uncommon')
  await filters.getByText('Fehlt mir').click()
  await expect(search(page)).toHaveValue('id:rg r:uncommon -is:owned')
  await search(page).fill('c:u')
  await expect(filters.getByRole('button', { name: 'Blau' })).toHaveAttribute('aria-pressed', 'true')
  await expect(filters.getByRole('button', { name: 'Rot' })).toHaveAttribute('aria-pressed', 'false')
  if (isMobile) {
    const show = filters.getByRole('button', { name: '1 Karte zeigen' })
    await expect(show).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('tooltip')).toBeHidden()
    expect((await show.boundingBox())?.height).toBeGreaterThan(30)
    await show.click()
    await expect(page.getByRole('button', { name: /Delver of Secrets/ })).toBeVisible()
  }
})

test('opens a card, switches the printing and closes with the back button', async ({ page }) => {
  await page.goto('/cards?q=bolt')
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

test('loads more cards while scrolling', async ({ page, db }) => {
  insertCards(
    db,
    Array.from({ length: 90 }, (_, index) => scryfallCard({ name: `Zombie ${index}` })),
  )
  await page.goto('/cards?q=zombie')
  await expect(inMain(page, '90 Karten')).toBeVisible()
  await expect(async () => {
    await page.mouse.wheel(0, 4000)
    await expect(page.locator('[data-card]')).toHaveCount(90, { timeout: 500 })
  }).toPass()
})

test.describe('first start', () => {
  test.use({
    // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
    db: async ({}, use) => use(openDb(':memory:')),
    importer: async ({ db }, use) => {
      const status: ImportStatus = { state: 'idle', percent: 0, error: null, cards: 0, dataFrom: null }
      await use({
        status: () => status,
        run: async () => {
          Object.assign(status, { state: 'running', percent: 40 })
          setTimeout(() => {
            insertCards(db, sampleCards())
            Object.assign(status, { state: 'idle', percent: 99, cards: 7, dataFrom: '2026-12-23T10:00:00Z' })
          }, 1200)
        },
        refresh: async () => {},
      })
    },
  })

  test('loads the card data', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Alle Karten laden' }).click()
    await expect(page.getByText('Karten werden geladen: 40 %')).toBeVisible()
    await expect(inMain(page, '5 Karten')).toBeVisible()
  })
})

test.describe('keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'phones have no keyboard')

  test('searches, changes the view, browses and adds cards', async ({ page }) => {
    await page.goto('/cards?sort=name&desc=false')
    await expect(inMain(page, '5 Karten')).toBeVisible()
    await page.keyboard.press('/')
    await expect(search(page)).toBeFocused()
    await page.keyboard.type('t:creature')
    await page.keyboard.press('Enter')
    await expect(inMain(page, '3 Karten')).toBeVisible()
    await page.keyboard.press('v')
    await page.getByRole('row', { name: /Bloodbraid Elf/ }).click()
    await expect(panel(page).getByRole('heading', { name: 'Bloodbraid Elf' })).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(panel(page).getByRole('heading', { name: /Delver of Secrets/ })).toBeVisible()
    await page.keyboard.press('+')
    await expect(panel(page).getByText('1× in deiner Sammlung')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
  })
})

test('an unknown address leads to the cards', async ({ page }) => {
  await page.goto('/sammlung/3')
  await expect(page).toHaveURL(/\/cards$/)
  await expect(search(page)).toBeVisible()
})
