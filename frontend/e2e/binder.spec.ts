import type { Page } from '@playwright/test'
import type { App } from './app.ts'
import { scryfallCard } from './cards.ts'
import { expect, inMain, panel, swipe, test } from './fixtures.ts'

const goblins = [1, 2, 3, 4, 5].map((cost) =>
  scryfallCard({ name: `Goblin ${cost}`, cmc: cost, colors: ['R'], prices: { eur: `${10 - cost}.00` } }),
)
const drake = scryfallCard({ name: 'Drake', cmc: 3, colors: ['U'], type_line: 'Creature — Drake' })

async function fillBinder(app: App) {
  await app.addCards([...goblins, drake])
  const collectionId = await app.createCollection('Trade binder', { color: 'blue' })
  for (const card of goblins) await app.add(card, { collectionId })
  await app.add(drake, { collectionId, quantity: 2, finish: 'foil' })
  return `/collections/${collectionId}`
}

const pocket = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const pageOf = (page: Page, number: number) => page.getByRole('region', { name: `Page ${number}`, exact: true })
const next = (page: Page) => page.getByRole('button', { name: 'Turn the page' })

test('shows a collection as a binder', async ({ page, app, isMobile }) => {
  const path = await fillBinder(app)
  await page.goto(path)
  await page.getByRole('link', { name: 'Binder', exact: true }).click()
  await expect(page).toHaveTitle('Trade binder, binder – Open Binder')
  await expect(pocket(page, 'Page 1, pocket 1: 2× Drake, Foil')).toBeVisible()
  await expect(pageOf(page, 1).getByRole('button')).toHaveCount(1)
  if (!isMobile) await expect(inMain(page, '2 pages with 9 pockets each')).toBeVisible()

  const dividers = page.getByRole('navigation', { name: 'Dividers' })
  await expect(dividers.getByRole('button')).toHaveText(['Blue', 'Red'])
  await dividers.getByRole('button', { name: 'Red' }).click()
  await expect(pocket(page, 'Page 2, pocket 5: Goblin 5')).toBeVisible()
  await expect(dividers.locator('[aria-current]')).toHaveText('Red')
  await expect(next(page)).toBeDisabled()
  await expect(pageOf(page, 1)).toBeHidden()

  await page.reload()
  await expect(pocket(page, 'Page 2, pocket 1: Goblin 1')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(pageOf(page, 1)).toBeVisible()
  await expect(pageOf(page, 2)).toBeHidden()

  await pocket(page, 'Page 1, pocket 1: 2× Drake, Foil').click()
  await expect(panel(page).getByRole('heading', { name: 'Drake' })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(panel(page).getByRole('heading', { name: 'Goblin 1' })).toBeVisible()
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await expect(pocket(page, 'Page 2, pocket 1: Goblin 1')).toBeVisible()
  await page.getByRole('link', { name: 'Back to the list' }).click()
  await expect(page).toHaveURL(new RegExp(`${path}$`))
})

test('follows how the user sorts the cards', async ({ page, app }) => {
  const path = await fillBinder(app)
  await page.goto(`${path}/binder`)
  await page.getByRole('button', { name: /^Set up/ }).click()

  await page.getByRole('radiogroup', { name: 'Pockets per page' }).getByText('4', { exact: true }).click()
  await expect(pageOf(page, 1).getByRole('listitem')).toHaveCount(4)
  await page.getByRole('button', { name: 'Side by side: one more' }).click()
  await expect(pageOf(page, 1).getByRole('listitem')).toHaveCount(6)

  await page.getByRole('switch', { name: 'A pocket for every copy' }).click()
  await expect(pocket(page, 'Page 1, pocket 2: Drake, Foil')).toBeVisible()
  await page.getByRole('switch', { name: 'Every group starts on a new page' }).click()
  await expect(pocket(page, 'Page 1, pocket 3: Goblin 1')).toBeVisible()

  await page.getByRole('combobox', { name: 'First by' }).click()
  await page.getByRole('option', { name: 'Price' }).click()
  await expect(pocket(page, 'Page 1, pocket 1: Goblin 1')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Dividers' })).toBeHidden()
  await page.getByRole('button', { name: 'Price: descending' }).click()
  await expect(pocket(page, 'Page 1, pocket 1: Goblin 5')).toBeVisible()

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(pocket(page, 'Page 1, pocket 1: Goblin 5')).toBeVisible()
  await expect(pageOf(page, 1).getByRole('listitem')).toHaveCount(6)
})

test('keeps a pocket free for every card that is missing from a set', async ({ page, app }) => {
  const cards = Array.from({ length: 11 }, (_, index) =>
    scryfallCard({ name: `Card ${index + 1}`, set: 'bnd', set_name: 'Bound', collector_number: String(index + 1) }),
  )
  await app.addCards(cards)
  await app.add(cards[1] ?? drake, { quantity: 3 })
  await page.goto('/sets/bnd')
  await page.getByRole('link', { name: 'Binder', exact: true }).click()
  await expect(pocket(page, 'Page 1, pocket 1: Card 1, missing')).toHaveText(/1$/)
  await expect(pocket(page, 'Page 1, pocket 2: 3× Card 2')).toBeVisible()
  await next(page).click()
  await expect(pocket(page, 'Page 2, pocket 2: Card 11, missing')).toBeVisible()
  await pocket(page, 'Page 2, pocket 2: Card 11, missing').click()
  await panel(page).getByRole('button', { name: 'Add to your collection' }).click()
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await expect(pocket(page, 'Page 2, pocket 2: Card 11')).toBeVisible()
})

test('shows an empty binder and one that does not exist', async ({ page, app }) => {
  await page.goto(`/collections/${await app.createCollection('New binder')}/binder`)
  await expect(pageOf(page, 1).getByRole('listitem')).toHaveCount(9)
  await expect(next(page)).toBeDisabled()
  await page.goto('/collections/999/binder')
  await expect(page.getByText('This collection does not exist any more.')).toBeVisible()
})

test('turns the page with a finger', async ({ page, app, isMobile }) => {
  test.skip(!isMobile, 'wide screens show both pages')
  await page.goto(`${await fillBinder(app)}/binder`)
  const drakePocket = pocket(page, 'Page 1, pocket 1: 2× Drake, Foil')
  await swipe(drakePocket, -30)
  await expect(pageOf(page, 2)).toBeHidden()
  await expect(drakePocket).toBeVisible()
  await swipe(drakePocket, -120)
  await expect(pocket(page, 'Page 2, pocket 1: Goblin 1')).toBeVisible()
  await expect(pageOf(page, 1)).toBeHidden()
  await swipe(pocket(page, 'Page 2, pocket 1: Goblin 1'), 120)
  await expect(drakePocket).toBeVisible()
})
