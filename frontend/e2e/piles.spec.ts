import type { Locator, Page, Route } from '@playwright/test'
import { testWithCamera as test } from './camera.ts'
import { madeUpCard } from './cardPictures.ts'
import { expect } from './fixtures.ts'

const [CARD, OTHER] = [5, 8]
const [NAME, OTHER_NAME] = ['Halosul Halnor', 'Torven Yorzen']
const list = (page: Page) => page.getByRole('region', { name: 'Scanned cards' })
const total = (page: Page, cards: string) => list(page).getByRole('heading', { name: new RegExp(`^${cards},`) })
const oneMore = (page: Page, name: string) => list(page).getByRole('button', { name: `${name}: one more` })

const count = (page: Page, cards: string) => page.getByRole('button', { name: `${cards} scanned` })
const tryAgain = (page: Page) => list(page).getByRole('button', { name: 'Try again' })
const undo = (page: Page) => page.getByRole('alert').getByRole('button', { name: 'Undo' })

/** The server does what it is asked to, but its answer never reaches the page. */
async function loseAnswers(page: Page, method: 'PUT' | 'DELETE', cutOff: (route: Route) => unknown): Promise<void> {
  await page.route('**/api/piles/*', async (route) => {
    if (route.request().method() !== method) return route.fallback()
    const headers = { ...route.request().headers(), 'sec-fetch-site': 'same-origin' }
    expect((await route.fetch({ headers })).status()).toBe(204)
    await cutOff(route)
  })
}

async function scanOne(page: Page, show: (card: number) => Promise<void>, card = CARD): Promise<void> {
  await show(card)
  await expect(page.getByRole('status')).toContainText(card === CARD ? NAME : OTHER_NAME)
}

async function openList(page: Page, cards: string): Promise<void> {
  await expect(count(page, cards)).toBeVisible()
  if (await list(page).isHidden()) await count(page, cards).click()
  await expect(list(page)).toBeVisible()
}

async function addTo(page: Page, collection: string): Promise<void> {
  await list(page)
    .getByRole('button', { name: /^(Add to a collection|Choose another collection)$/ })
    .click()
  await page.getByRole('dialog', { name: /^Add/ }).getByRole('button', { name: collection }).click()
  // The list covers the camera of a phone, so it closes there.
  if (test.info().project.name === 'phone') await expect(list(page)).toBeHidden()
}

test.beforeEach(async ({ app }) => {
  await app.addCards([madeUpCard(CARD), madeUpCard(OTHER)])
  await app.readPictures()
})

test('adds a pile only once when the first answer gets lost', async ({ page, app, show }) => {
  await app.createCollection('Red binder')
  await page.goto('/scan')
  await scanOne(page, show)
  await openList(page, '1 card')
  await loseAnswers(page, 'PUT', (route) => route.abort())
  await addTo(page, 'Red binder')
  await expect(page.getByText(/^The server does not answer.*It is not known whether 1 card arrived/)).toBeVisible()
  await openList(page, '1 card')
  await page.unroute('**/api/piles/*')
  await tryAgain(page).click()
  await expect(page.getByText('Added 1 card to “Red binder”')).toBeVisible()
  await expect(count(page, '0 cards')).toBeVisible()
  await expect(tryAgain(page)).toBeHidden()
  expect((await app.copies()).map(({ quantity }) => quantity)).toEqual([1])
})

test('gives up after ten seconds and still adds the pile only once after the app was closed', async ({
  page,
  app,
  show,
  context,
}) => {
  await app.createCollection('Red binder')
  await app.createCollection('Blue binder')
  await page.clock.install()
  await page.goto('/scan')
  await scanOne(page, show)
  await openList(page, '1 card')
  await loseAnswers(page, 'PUT', () => {})
  await addTo(page, 'Red binder')
  await expect(async () => expect(await app.copies()).toHaveLength(1)).toPass()
  await openList(page, '1 card')
  await expect(list(page).getByText('1 card on the way to “Red binder” …')).toBeVisible()
  await page.clock.fastForward(10_000)
  await expect(list(page).getByText(/^It is not known whether 1 card arrived in “Red binder”/)).toBeVisible()

  await page.getByRole('button', { name: 'Close list' }).click()
  await scanOne(page, show, OTHER)
  await openList(page, '2 cards')
  await expect(total(page, '1 card')).toBeVisible()
  await page.unroute('**/api/piles/*')
  await addTo(page, 'Blue binder')
  await expect(page.getByText('Added 1 card to “Blue binder”')).toBeVisible()
  await expect(tryAgain(page)).toBeVisible({ visible: await list(page).isVisible() })

  const later = await context.newPage()
  await page.close()
  await later.goto('/collections')
  await later.getByRole('link', { name: 'Scan 1 card not in a collection yet' }).click()
  await tryAgain(later).click()
  await expect(later.getByText('Added 1 card to “Red binder”')).toBeVisible()
  const added = (await app.entries()).map(({ collectionName, card, quantity }) => [collectionName, card.name, quantity])
  expect(added).toEqual([
    ['Red binder', NAME, 1],
    ['Blue binder', OTHER_NAME, 1],
  ])
})

test('takes out exactly the pile, and the same cards count again', async ({ page, app, show }) => {
  const collectionId = await app.createCollection('Red binder')
  await app.add(NAME, { collectionId, quantity: 2 })
  const quantities = async () => (await app.copies()).map(({ quantity }) => quantity)
  await page.goto('/scan')
  await scanOne(page, show)
  await openList(page, '1 card')
  await addTo(page, 'Red binder')
  await expect(page.getByText('Added 1 card to “Red binder”')).toBeVisible()
  expect(await quantities()).toEqual([3])

  await loseAnswers(page, 'DELETE', (route) => route.abort())
  await undo(page).click()
  await expect(page.getByText(/^The server does not answer.*It is not known whether undoing took 1 card/)).toBeVisible()
  await page.unroute('**/api/piles/*')
  await openList(page, '1 card')
  await tryAgain(page).click()
  await expect(total(page, '1 card')).toBeVisible()
  await expect(tryAgain(page)).toBeHidden()
  expect(await quantities()).toEqual([2])

  await addTo(page, 'Red binder')
  await expect(page.getByText('Added 1 card to “Red binder”')).toBeVisible()
  expect(await quantities()).toEqual([3])
})

test('puts the cards back into the list when another device has deleted the collection', async ({
  page,
  app,
  show,
}) => {
  const id = await app.createCollection('Red binder')
  await app.createCollection('Blue binder')
  await page.goto('/scan')
  await scanOne(page, show)
  await openList(page, '1 card')
  await app.deleteCollection(id)
  await addTo(page, 'Red binder')
  await expect(page.getByText('This collection no longer exists. The cards are in the list again.')).toBeVisible()
  await openList(page, '1 card')
  await expect(total(page, '1 card')).toBeVisible()
  await addTo(page, 'Blue binder')
  await expect(page.getByText('Added 1 card to “Blue binder”')).toBeVisible()
  expect(await app.copies()).toHaveLength(1)
})

test('adds a pile once when two windows send it at the same time', async ({ page, app, show, context }) => {
  await app.createCollection('Red binder')
  await page.goto('/scan')
  await scanOne(page, show)
  await openList(page, '1 card')
  await page.route('**/api/piles/*', (route) => route.abort())
  await addTo(page, 'Red binder')
  await expect(page.getByText(/^The server does not answer/)).toBeVisible()
  await openList(page, '1 card')
  await page.unroute('**/api/piles/*')
  const other = await context.newPage()
  await other.goto('/scan')
  await expect(tryAgain(other)).toBeVisible()
  await expect(tryAgain(page)).toBeVisible()
  await Promise.all([page, other].map((window) => tryAgain(window).click()))
  await expect(tryAgain(page)).toBeHidden()
  await expect(tryAgain(other)).toBeHidden()
  await expect(async () => {
    const offers = await Promise.all([undo(page).count(), undo(other).count()])
    expect(offers.toSorted()).toEqual([0, 1])
  }).toPass()
  expect((await app.copies()).map(({ quantity }) => quantity)).toEqual([1])
})

test('keeps every card when two windows change the list at the same time', async ({ page, show, context }) => {
  await page.goto('/scan')
  await scanOne(page, show)
  await scanOne(page, show, OTHER)
  await openList(page, '2 cards')
  const other = await context.newPage()
  await other.goto('/scan')
  await expect(total(other, '2 cards')).toBeVisible()

  const tapOften = (button: Locator) =>
    button.evaluate(async (element: HTMLElement) => {
      for (let taps = 0; taps < 40; taps++) {
        element.click()
        await new Promise((resolve) => setTimeout(resolve))
      }
    })
  await Promise.all([tapOften(oneMore(page, NAME)), tapOften(oneMore(other, OTHER_NAME))])
  await expect(total(page, '82 cards')).toBeVisible()
  await expect(total(other, '82 cards')).toBeVisible()
  await page.reload()
  await expect(total(page, '82 cards')).toBeVisible()
})

/** Not a single character is left. */
const fillStorage = (page: Page) =>
  page.evaluate(() => {
    let filler = ''
    for (let size = 2 ** 24; size >= 1; size /= 2) {
      try {
        localStorage.setItem('filler', filler + ' '.repeat(size))
        filler += ' '.repeat(size)
      } catch {}
    }
  })

test('does not count a card without space for it, and can still add the others', async ({ page, app, show }) => {
  await app.createCollection('Red binder')
  await page.goto('/scan')
  await scanOne(page, show)
  await fillStorage(page)
  await show(OTHER)
  await expect(page.getByText(/no space left for more scanned cards/)).toBeVisible()
  await expect(page.getByRole('status')).toContainText(NAME)
  await expect(count(page, '1 card')).toBeVisible()

  await openList(page, '1 card')
  await page.route('**/api/piles/*', (route) => route.abort())
  await addTo(page, 'Red binder')
  await expect(page.getByText(/^The server does not answer/)).toBeVisible()
  await page.reload()
  await openList(page, '1 card')
  await page.unroute('**/api/piles/*')
  await tryAgain(page).click()
  await expect(page.getByText('Added 1 card to “Red binder”')).toBeVisible()
  expect(await app.copies()).toHaveLength(1)
})

test('scans without storage too, and says that the list will not last', async ({ page, show }) => {
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('', 'SecurityError')
        },
      })
    }
  })
  await page.goto('/scan')
  await expect(page.getByText(/your list is gone when you close the page/)).toBeVisible()
  await scanOne(page, show)
  await openList(page, '1 card')
  await expect(list(page).getByText(/your list is gone when you close the page/)).toBeVisible()
  await oneMore(page, NAME).click()
  await expect(total(page, '2 cards')).toBeVisible()
})
