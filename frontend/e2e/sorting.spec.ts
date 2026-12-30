import type { Page } from '@playwright/test'
import { UNSORTED } from '../src/shared/collections.ts'
import type { App } from './app.ts'
import { type ScryfallCard, scryfallCard } from './cards.ts'
import { expect, inMain, panel, test } from './fixtures.ts'

const setOf = (code: string, name: string, released: string, size: number) =>
  Array.from({ length: size }, (_, index) =>
    scryfallCard({
      name: `${name} ${index + 1}`,
      set: code,
      set_name: name,
      collector_number: String(index + 1),
      released_at: released,
    }),
  )
const old = setOf('old', 'Old', '2020-01-01', 2) as [ScryfallCard, ScryfallCard]
const bound = setOf('bnd', 'Bound', '2024-01-01', 11)
const card = (number: number) => bound[number - 1] as ScryfallCard

/** The second and the third card are in the binder already. */
async function fillBinder(app: App) {
  await app.addCards([...old, ...bound])
  const collectionId = await app.createCollection('Trade binder')
  for (const number of [2, 3]) await app.add(card(number), { collectionId })
  await app.setUpBinder(collectionId, { sheets: 20, emptyPages: true })
  return { collectionId, path: `/collections/${collectionId}` }
}

const part = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const step = (page: Page, name: RegExp) => page.getByRole('listitem').getByRole('checkbox', { name })

test('leads through the binder with new cards', async ({ page, app }) => {
  const { collectionId, path } = await fillBinder(app)
  await page.goto(path)
  await expect(inMain(page, 'Trade binder')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Put away' })).toBeHidden()

  await app.add(card(2), { collectionId, finish: 'foil' })
  await app.add(card(3), { collectionId, quantity: 2 })
  await app.add(card(10), { collectionId, quantity: 2 })
  await page.reload()
  await expect(page.getByText('5 cards still have to go into the binder.')).toBeVisible()
  await page.getByRole('link', { name: 'Put away' }).click()
  await expect(page).toHaveTitle('Put away: Trade binder – Open Binder')
  await expect(page.getByText('0 of 5 cards put away')).toBeVisible()
  await expect(page.getByRole('region')).toHaveCount(3)
  await expect(part(page, 'Straight into the bulk').getByRole('listitem')).toHaveText([/^2× Bound 3/])
  await expect(part(page, 'Sheet 1 front').getByRole('listitem')).toHaveText([
    /Bound 2BND #2, Foil EN NMGoes out into the bulk: Normal, English, Near MintPocket 2$/,
  ])
  await expect(part(page, 'Sheet 1 back').getByRole('listitem')).toHaveText([/Bound 10.*1 more for the bulkPocket 1$/])

  await part(page, 'Straight into the bulk')
    .getByRole('checkbox', { name: /^Everything/ })
    .click()
  await step(page, /Bound 2/).click()
  await step(page, /Bound 10/).click()
  await expect(page.getByText('5 of 5 cards put away')).toBeVisible()
  await expect(page.getByText('Everything is in its place')).toBeVisible()
  await step(page, /Bound 10/).click()
  await expect(page.getByText('3 of 5 cards put away')).toBeVisible()
  await expect(async () => expect((await app.collections())[0]?.toSort).toBe(2)).toPass()

  await page.reload()
  await expect(page.getByText('0 of 2 cards put away')).toBeVisible()
  await page.getByRole('link', { name: 'Show Sheet 1 back in the binder' }).click()
  await expect(page.getByRole('button', { name: /^Sheet 1 back, pocket 1: Bound 10/ })).toHaveAttribute('aria-current')
  await page.goBack()
  await page.getByRole('button', { name: 'Check everything off' }).click()
  await expect(page.getByText('2 of 2 cards put away')).toBeVisible()
  await page.getByRole('link', { name: 'Back to “Trade binder”' }).click()
  await expect(inMain(page, 'Trade binder')).toBeVisible()
  await expect(page.getByText(/still ha/)).toBeHidden()
})

test('shows again what could not be checked off', async ({ page, app }) => {
  const { path } = await fillBinder(app)
  const { id: collectionId } = (await app.collections())[0] ?? { id: UNSORTED }
  await app.add(card(5), { collectionId })
  await page.route('**/api/entries/sorted', (route) => route.fulfill({ status: 503, json: {} }))
  await page.goto(`${path}/sort`)
  await step(page, /Bound 5/).click()
  await expect(page.getByText('The server answers with status 503.')).toBeVisible()
  await expect(step(page, /Bound 5/)).not.toBeChecked()
  await expect(page.getByText('0 of 1 card put away')).toBeVisible()
})

test('leads from moved cards to the list and says which cards have to make room', async ({ page, app }) => {
  const { path } = await fillBinder(app)
  await app.add(old[0], { collectionId: UNSORTED })
  await page.goto(`/collections/${UNSORTED}?card=${old[0].id}`)
  await panel(page).getByRole('button', { name: 'Move to another collection' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Trade binder' }).click()
  await expect(panel(page).getByText('Sheet 1 front, pocket 1 (not put away yet)')).toBeVisible()
  await page.getByRole('button', { name: 'Put away' }).click()
  await expect(page).toHaveURL(new RegExp(`${path}/sort$`))
  await expect(
    page.getByText(
      '2 cards in the binder move on, because new ones come in between. It starts with Bound 2, from Sheet 1 front, pocket 2 to Sheet 1 back, pocket 2.',
    ),
  ).toBeVisible()
  await expect(step(page, /Old 1/)).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Everything is in its place')).toBeVisible()
})

test('asks for the number of sheets first', async ({ page, app }) => {
  const collectionId = await app.createCollection('Box')
  await page.goto(`/collections/${collectionId}/sort`)
  await expect(page.getByText('How thick is your binder?')).toBeVisible()
  await page.getByRole('link', { name: 'Set up the binder' }).click()
  await expect(page).toHaveURL(new RegExp(`/collections/${collectionId}/binder$`))
  await page.goto('/collections/999/sort')
  await expect(page.getByText('This collection does not exist any more.')).toBeVisible()
})
