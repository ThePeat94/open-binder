import { createCollection } from '../server/collections.ts'
import { openDb } from '../server/db.ts'
import { insertCards, sampleCards, scryfallCard } from '../server/testing/cards.ts'
import type { ImportStatus } from '../shared/api.ts'
import { expect, inMain, panel, search, test } from './fixtures.ts'

test('finds cards with the search syntax and keeps the search in the link', async ({ page }) => {
  await page.goto('/cards')
  await search(page).fill('c:r mv<=2')
  await expect(inMain(page, '1 card')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Lightning Bolt/ })).toBeVisible()
  await page.reload()
  await expect(search(page)).toHaveValue('c:r mv<=2')
  await expect(inMain(page, '1 card')).toBeVisible()
})

test('explains a wrong search field', async ({ page }) => {
  await page.goto('/cards')
  await search(page).fill('colour:red')
  await expect(page.getByText('“colour” is not a search field.')).toBeVisible()
})

test('filter panel and search bar stay in sync', async ({ page, isMobile }) => {
  await page.goto('/cards')
  if (isMobile) await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('region', { name: 'Filters' })
  await filters.getByRole('button', { name: 'Red' }).click()
  await filters.getByRole('button', { name: 'Green' }).click()
  await expect(search(page)).toHaveValue('c:rg')
  await filters.getByText('Commander', { exact: true }).click()
  await expect(search(page)).toHaveValue('id:rg')
  await filters.getByRole('button', { name: 'Uncommon' }).click()
  await expect(search(page)).toHaveValue('id:rg r:uncommon')
  await filters.getByText('Missing').click()
  await expect(search(page)).toHaveValue('id:rg r:uncommon -is:owned')
  await search(page).fill('c:u')
  await expect(filters.getByRole('button', { name: 'Blue' })).toHaveAttribute('aria-pressed', 'true')
  await expect(filters.getByRole('button', { name: 'Red' })).toHaveAttribute('aria-pressed', 'false')
  if (isMobile) {
    const show = filters.getByRole('button', { name: 'Show 1 card' })
    await expect(show).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('tooltip')).toBeHidden()
    expect((await show.boundingBox())?.height).toBeGreaterThan(30)
    await show.click()
    await expect(page.getByRole('button', { name: /^Delver of Secrets/ })).toBeVisible()
  }
})

test('shows the active filters above the results and removes them', async ({ page, db }) => {
  createCollection(db, 'Binder')
  await page.goto('/cards')
  await page.getByRole('button', { name: 'Red creatures for up to 2 mana' }).click()
  await expect(search(page)).toHaveValue('t:creature c=r mv<=2')
  const active = page.getByRole('list', { name: 'Active filters' })
  await expect(active.getByRole('listitem')).toHaveText(['Creatures', 'Exactly', 'Mana value ≤ 2', 'Clear all'])
  await active.getByRole('button', { name: 'Remove filter: Creatures' }).click()
  await expect(inMain(page, '1 card')).toBeVisible()
  await active.getByRole('button', { name: 'Remove filter: Exactly red' }).click()
  await expect(search(page)).toHaveValue('mv<=2')

  await page.goto('/cards?q=bolt in=Binder&prints=true')
  await expect(page.getByText('No card matches the search and all of these filters.')).toBeVisible()
  await active.getByRole('button', { name: 'Remove filter: In “Binder”' }).click()
  await expect(inMain(page, '2 cards')).toBeVisible()
  await active.getByRole('button', { name: 'Clear all' }).click()
  await expect(active).toBeHidden()
  await expect(search(page)).toHaveValue('bolt')
  await expect(inMain(page, '1 card')).toBeVisible()
})

test('says what to try when no card has the name', async ({ page }) => {
  await page.goto('/cards?q=goblin')
  await page.getByRole('button', { name: 'Search tokens and extras too' }).click()
  await expect(page.getByRole('button', { name: 'Goblin €0.10' })).toBeVisible()
})

test('opens a card, switches the printing and closes with the back button', async ({ page }) => {
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await expect(panel(page).getByRole('heading', { name: 'Lightning Bolt' })).toBeVisible()
  await expect(panel(page).getByText('2 printings')).toBeVisible()
  await panel(page)
    .getByRole('button', { name: /Limited Edition Alpha/ })
    .click()
  await expect(panel(page).getByRole('definition').first()).toHaveText('€412.50')
  await page.goBack()
  await expect(panel(page)).toBeHidden()
  await expect(search(page)).toHaveValue('bolt')
})

test('adds cards from the results to the chosen collection and takes one back', async ({ page, db }) => {
  createCollection(db, 'Binder')
  createCollection(db, 'Trade box')
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: 'Adds to Binder' }).click()
  await page.getByRole('button', { name: 'Trade box' }).click()
  await page.getByRole('button', { name: 'Adds to Trade box' }).click()
  await page.getByRole('combobox', { name: 'Finish' }).click()
  await page.getByRole('option', { name: 'Foil', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Adds to Trade box Foil' })).toBeVisible()

  const add = page.getByRole('button', { name: 'Add Lightning Bolt' })
  await add.click()
  await expect(page.getByText('“Trade box” now has 1× Lightning Bolt.')).toBeVisible()
  await add.press('Enter')
  await expect(page.getByText('“Trade box” now has 2× Lightning Bolt.')).toBeVisible()
  await expect(page.getByRole('button', { name: /2× Lightning Bolt/ })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: /1× Lightning Bolt/ })).toBeVisible()
  expect(db.prepare('SELECT finish, quantity FROM entries').all()).toMatchObject([{ finish: 'foil', quantity: 1 }])
})

test('adds a card from the table', async ({ page }) => {
  await page.goto('/cards?q=bolt&view=table')
  await page.getByRole('button', { name: 'Add Lightning Bolt' }).click()
  await expect(page.getByText('Your collection now has 1× Lightning Bolt.')).toBeVisible()
  await expect(panel(page)).toBeHidden()
})

test('sorts a set by number and shows the numbers', async ({ page, db }) => {
  insertCards(
    db,
    ['10', '12b', '9', '12a'].map((collector_number) => scryfallCard({ set: 'blb', collector_number })),
  )
  await page.goto('/cards?q=s:blb')
  await page.getByRole('combobox', { name: 'Sort by' }).click()
  await page.getByRole('option', { name: 'Number in set' }).click()
  const numbers = page.getByRole('main').getByText(/^#/)
  await expect(numbers).toHaveText(['#9', '#10', '#12a', '#12b'])
  await page.getByRole('button', { name: 'Sort descending' }).click()
  await expect(numbers).toHaveText(['#12b', '#12a', '#10', '#9'])
})

test('loads more cards while scrolling', async ({ page, db }) => {
  insertCards(
    db,
    Array.from({ length: 90 }, (_, index) => scryfallCard({ name: `Zombie ${index}` })),
  )
  await page.goto('/cards?q=zombie')
  await expect(inMain(page, '90 cards')).toBeVisible()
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
    await page.getByRole('button', { name: 'Load all cards' }).click()
    await expect(page.getByText('Loading cards: 40%')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Room for your cards' })).toBeVisible()
  })
})

test.describe('keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'phones have no keyboard')

  test('searches, changes the view, browses and adds cards', async ({ page }) => {
    await page.goto('/cards?sort=name&desc=false')
    await expect(inMain(page, '5 cards')).toBeVisible()
    await page.keyboard.press('/')
    await expect(search(page)).toBeFocused()
    await page.keyboard.type('t:creature')
    await page.keyboard.press('Enter')
    await expect(inMain(page, '3 cards')).toBeVisible()
    await page.keyboard.press('v')
    await page.getByRole('row', { name: /Bloodbraid Elf/ }).click()
    await expect(panel(page).getByRole('heading', { name: 'Bloodbraid Elf' })).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(panel(page).getByRole('heading', { name: /^Delver of Secrets/ })).toBeVisible()
    await page.keyboard.press('+')
    await expect(panel(page).getByText('1× in your collection')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel(page)).toBeHidden()
  })
})

test('an unknown address leads to the start page', async ({ page }) => {
  await page.goto('/unknown/3')
  await expect(page.getByRole('heading', { name: 'Room for your cards' })).toBeVisible()
})
