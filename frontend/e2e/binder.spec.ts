import type { Page } from '@playwright/test'
import { UNSORTED } from '../src/shared/collections.ts'
import type { App } from './app.ts'
import { scryfallCard } from './cards.ts'
import { expect, inMain, panel, swipe, test } from './fixtures.ts'

const setOf = (code: string, name: string, released: string, size: number) =>
  Array.from({ length: size }, (_, index) =>
    scryfallCard({
      name: `${name} ${index + 1}`,
      set: code,
      set_name: name,
      collector_number: String(index + 1),
      released_at: released,
      colors: [index % 2 ? 'U' : 'R'],
      prices: { eur: `${index + 1}.00`, eur_foil: `${index + 1}.50` },
    }),
  )
const old = setOf('old', 'Old', '2020-01-01', 2)
const bound = setOf('bnd', 'Bound', '2024-01-01', 11)

/** The first set has a gap on its only page, the second one goes over two pages. */
async function fillBinder(app: App) {
  await app.addCards([...old, ...bound])
  const collectionId = await app.createCollection('Trade binder', { color: 'blue' })
  const put = (card = old[0], copy = {}) => app.add(card as (typeof old)[number], { collectionId, ...copy })
  await put(old[1])
  await put(bound[1], { quantity: 3 })
  await put(bound[1], { finish: 'foil' })
  await put(bound[2])
  await put(bound[9])
  return `/collections/${collectionId}`
}

const pocket = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const pageOf = (page: Page, number: number) =>
  page.getByRole('region', { name: `Sheet ${Math.ceil(number / 2)} ${number % 2 ? 'front' : 'back'}`, exact: true })
const next = (page: Page) => page.getByRole('button', { name: 'Turn the page' })

test('sorts by set and number, with one card in a pocket and gaps for the missing ones', async ({
  page,
  app,
  isMobile,
}) => {
  const path = await fillBinder(app)
  await page.goto(path)
  await page.getByRole('link', { name: 'Binder', exact: true }).click()
  await expect(page).toHaveTitle('Trade binder, binder – Open Binder')
  await expect(pocket(page, 'Sheet 1 front, pocket 1: Old 1, missing')).toHaveText(/1$/)
  await expect(pocket(page, 'Sheet 1 front, pocket 2: Old 2')).toBeVisible()
  await expect(pageOf(page, 1).getByRole('button')).toHaveCount(2)
  if (!isMobile) await expect(inMain(page, '2 sheets, 9 pockets per page')).toBeVisible()

  const dividers = page.getByRole('navigation', { name: 'Dividers' })
  await expect(dividers.getByRole('button')).toHaveText(['Old1/2', 'Bound3/11'])
  await dividers.getByRole('button', { name: 'Bound' }).click()
  await expect(pocket(page, 'Sheet 1 back, pocket 1: Bound 1, missing')).toBeVisible()
  const second = pocket(page, 'Sheet 1 back, pocket 2: Bound 2, Foil, 3 more for the bulk')
  await expect(second).toHaveText(/\+3$/)
  const [card, badge] = [await second.boundingBox(), await second.getByText('+3').boundingBox()]
  expect(badge?.y, 'the lower half has the artist and the copyright').toBeLessThan(
    (card?.y ?? 0) + (card?.height ?? 0) / 2,
  )
  await expect(pocket(page, 'Sheet 1 back, pocket 3: Bound 3')).toBeVisible()
  await expect(dividers.locator('[aria-current]')).toHaveText(/^Bound/)
  await expect(pageOf(page, 1)).toBeHidden()
  if (isMobile) await next(page).click()
  await expect(pocket(page, 'Sheet 2 front, pocket 1: Bound 10')).toBeVisible()
  await expect(pocket(page, 'Sheet 2 front, pocket 2: Bound 11, missing')).toBeVisible()
  await expect(next(page)).toBeDisabled()

  await page.reload()
  await expect(pocket(page, 'Sheet 2 front, pocket 1: Bound 10')).toBeVisible()
  await pocket(page, 'Sheet 2 front, pocket 1: Bound 10').click()
  await expect(panel(page).getByRole('heading', { name: 'Bound 10' })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(panel(page).getByRole('heading', { name: 'Bound 11' })).toBeVisible()
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await page.keyboard.press('ArrowLeft')
  await expect(pageOf(page, 3)).toBeHidden()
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

  await page.getByRole('switch', { name: 'Every group starts on a new page' }).click()
  await expect(pocket(page, 'Sheet 1 front, pocket 4: Bound 2, Foil, 3 more for the bulk')).toBeVisible()
  await page.getByRole('switch', { name: 'Gaps for missing cards' }).click()
  await expect(pocket(page, 'Sheet 1 front, pocket 1: Old 2')).toBeVisible()
  await expect(pocket(page, 'Sheet 1 front, pocket 2: Bound 2, Foil, 3 more for the bulk')).toBeVisible()
  await page.getByRole('switch', { name: 'A pocket for every copy' }).click()
  await expect(pocket(page, 'Sheet 1 front, pocket 4: Bound 2')).toBeVisible()
  await expect(pocket(page, 'Sheet 1 front, pocket 5: Bound 2, Foil')).toBeVisible()
  await page.getByRole('switch', { name: 'A pocket for every copy' }).click()

  await page.getByRole('combobox', { name: 'First by' }).click()
  await page.getByRole('option', { name: 'Color', exact: true }).click()
  await expect(pocket(page, 'Sheet 1 front, pocket 3: Bound 10')).toBeVisible()
  await expect(pocket(page, 'Sheet 1 front, pocket 4: Bound 3')).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Gaps for missing cards' })).toBeHidden()
  await page.getByRole('combobox', { name: 'First by' }).click()
  await page.getByRole('option', { name: 'Price' }).click()
  await expect(pocket(page, 'Sheet 1 front, pocket 1: Bound 10')).toBeVisible()
  await page.getByRole('button', { name: 'Price: descending' }).click()
  await expect(pocket(page, 'Sheet 1 front, pocket 4: Bound 10')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Dividers' })).toBeHidden()

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(pocket(page, 'Sheet 1 front, pocket 4: Bound 10')).toBeVisible()
  await expect(pageOf(page, 1).getByRole('listitem')).toHaveCount(6)
})

test('leaves out the pages of a set on which every card is missing', async ({ page, app }) => {
  const wide = setOf('wid', 'Wide', '2022-01-01', 30)
  await app.addCards(wide)
  const collectionId = await app.createCollection('Box')
  await app.add(wide[12] as (typeof wide)[number], { collectionId })
  await page.goto(`/collections/${collectionId}/binder`)
  await expect(pocket(page, 'Sheet 1 front, pocket 1: Wide 10, missing')).toBeVisible()
  await expect(pocket(page, 'Sheet 1 front, pocket 4: Wide 13')).toBeVisible()
  await expect(next(page)).toBeDisabled()

  await page.getByRole('button', { name: /^Set up/ }).click()
  await page.getByRole('switch', { name: 'Also pages without your cards' }).click()
  await expect(pocket(page, 'Sheet 1 front, pocket 1: Wide 1, missing')).toBeVisible()
  await page.reload()
  await next(page).click()
  await expect(pocket(page, 'Sheet 1 back, pocket 4: Wide 13')).toBeVisible()
})

test('goes on in the next binder when all sheets are full', async ({ page, app, isMobile }) => {
  await page.goto(`${await fillBinder(app)}/binder`)
  await page.getByRole('button', { name: /^Set up/ }).click()
  const sheets = page.getByRole('radiogroup', { name: 'Sheets per binder' })
  await sheets.getByText('20', { exact: true }).click()
  await expect(page.getByText('With front and back, 360 cards fit into each binder.')).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Also pages without your cards' })).toBeChecked()
  await sheets.getByText('40', { exact: true }).click()
  await expect(page.getByText(/With more than 30 sheets, pages without your cards are left out/)).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Also pages without your cards' })).not.toBeChecked()
  await page.getByRole('button', { name: /^Sheets: 40/ }).click()
  await page.getByRole('textbox', { name: /^Sheets/ }).fill('1')
  await page.keyboard.press('Enter')
  await expect(pocket(page, 'Binder 1, sheet 1 front, pocket 2: Old 2')).toBeVisible()
  await page.reload()

  await next(page).click()
  await expect(pocket(page, 'Binder 1, sheet 1 back, pocket 3: Bound 3')).toBeVisible()
  await next(page).click()
  const tenth = pocket(page, 'Binder 2, sheet 1 front, pocket 1: Bound 10')
  await expect(tenth).toBeVisible()
  if (!isMobile) {
    await expect(inMain(page, 'Binder 2 of 2')).toBeVisible()
    await tenth.hover()
    await expect(page.getByRole('tooltip')).toHaveText('Binder 2, sheet 1 front, pocket 1Bound 10')
  }
  await next(page).click()
  await expect(next(page)).toBeDisabled()
  await page.getByRole('navigation', { name: 'Dividers' }).getByRole('button', { name: 'Old' }).click()
  await expect(pocket(page, 'Binder 1, sheet 1 front, pocket 2: Old 2')).toBeVisible()
  await page.getByRole('combobox', { name: 'Go to binder' }).click()
  await page.getByRole('option', { name: 'Binder 2' }).click()
  await expect(tenth).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(pocket(page, 'Binder 1, sheet 1 back, pocket 3: Bound 3')).toBeVisible()
})

test('says in the details of a card in which pocket it is', async ({ page, app }) => {
  const path = await fillBinder(app)
  const collectionId = Number(path.split('/').at(-1))
  await app.add(bound[1] as (typeof bound)[number], { collectionId: UNSORTED })
  await page.goto(`${path}?card=${bound[1]?.id}`)
  await expect(panel(page).getByText('5× in your collection')).toBeVisible()
  await expect(panel(page).getByText(/sheet/i)).toBeHidden()

  await app.setUpBinder(collectionId, { sheets: 1 })
  await page.reload()
  await expect(panel(page).getByText('For the bulk')).toHaveCount(1)
  const place = panel(page).getByRole('link', { name: 'Binder 1, sheet 1 back, pocket 2' })
  await expect(place).toHaveCount(1)
  await page.goto(`${path}?card=${bound[9]?.id}`)
  await panel(page).getByRole('link', { name: 'Binder 2, sheet 1 front, pocket 1' }).click()
  const tenth = pocket(page, 'Binder 2, sheet 1 front, pocket 1: Bound 10')
  await expect(tenth).toHaveAttribute('aria-current', 'true')
  await expect(panel(page)).toBeHidden()

  await page.keyboard.press('ArrowLeft')
  const second = pocket(page, 'Binder 1, sheet 1 back, pocket 2: Bound 2, Foil, 3 more for the bulk')
  await second.click()
  await expect(panel(page).getByRole('heading', { name: 'Bound 2' })).toBeVisible()
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await expect(second).toBeVisible()
})

test('shows a set as a binder with the cards from all collections', async ({ page, app }) => {
  await fillBinder(app)
  await app.add(bound[2] as (typeof bound)[number], { finish: 'foil' })
  await page.goto('/sets/bnd')
  await page.getByRole('link', { name: 'Binder', exact: true }).click()
  await expect(pocket(page, 'Sheet 1 front, pocket 1: Bound 1, missing')).toHaveText(/1$/)
  await expect(pocket(page, 'Sheet 1 front, pocket 2: Bound 2, Foil, 3 more for the bulk')).toBeVisible()
  await expect(pocket(page, 'Sheet 1 front, pocket 3: Bound 3, Foil, 1 more for the bulk')).toBeVisible()
  await next(page).click()
  await pocket(page, 'Sheet 1 back, pocket 2: Bound 11, missing').click()
  await panel(page).getByRole('button', { name: 'Add to your collection' }).click()
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await expect(pocket(page, 'Sheet 1 back, pocket 2: Bound 11')).toBeVisible()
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
  const first = pocket(page, 'Sheet 1 front, pocket 2: Old 2')
  await swipe(first, -30)
  await expect(pageOf(page, 2)).toBeHidden()
  await expect(first).toBeVisible()
  await swipe(first, -120)
  await expect(pocket(page, 'Sheet 1 back, pocket 3: Bound 3')).toBeVisible()
  await expect(pageOf(page, 1)).toBeHidden()
  await swipe(pocket(page, 'Sheet 1 back, pocket 3: Bound 3'), 120)
  await expect(first).toBeVisible()
})
