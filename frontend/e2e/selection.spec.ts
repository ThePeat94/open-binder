import type { Locator, Page } from '@playwright/test'
import { type NewEntry, UNSORTED } from '../src/shared/collections.ts'
import type { App } from './app.ts'
import { SAMPLE_CARDS, type ScryfallCard, scryfallCard } from './cards.ts'
import { expect, inMain, panel, search, test } from './fixtures.ts'

/** One entry each for `count` cards from "Card 0" on, added in this order. */
const addMany = async (app: App, count: number, input: Partial<NewEntry> = {}) => {
  const cards = Array.from({ length: count }, (_, index) => scryfallCard({ name: `Card ${index}` }))
  await app.addCards(cards)
  for (const card of cards) await app.add(card, input)
}

const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#775"/></svg>'

const card = (page: Page, name: RegExp) => page.getByRole('button', { name })
const mark = (page: Page, name: RegExp) => page.getByRole('checkbox', { name })
const bar = (page: Page) => page.getByRole('region', { name: 'Selected cards' })
const isSelected = (page: Page, cards: string) => expect(bar(page).getByText(`${cards} selected`)).toBeVisible()

/** Touches the way a finger does, which Playwright can only do for short taps. */
async function touch(page: Page, target: Locator, { forMs, moveBy = 0 }: { forMs: number; moveBy?: number }) {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  if (!box) throw new Error('Nothing to touch')
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const session = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints })
  await send('touchStart', [{ x, y }])
  for (let step = 1; step <= 10 && moveBy; step++) await send('touchMove', [{ x, y: y + (moveBy * step) / 10 }])
  await page.waitForTimeout(forMs)
  await send('touchEnd', [])
  await session.detach()
}

test('selects cards by holding one and brings removed cards back', async ({ page, app, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen')
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: PICTURE }),
  )
  await page.addInitScript(() => {
    addEventListener('contextmenu', (event) =>
      setTimeout(() => sessionStorage.setItem('menu', `${!event.defaultPrevented}`)),
    )
  })
  const before = await app.addLongAgo([
    ['Lightning Bolt', { quantity: 3 }],
    ['Sol Ring', { quantity: 2, finish: 'foil', language: 'de', condition: 'played' }],
    ['Bloodbraid Elf'],
  ])

  await page.goto('/collections')
  await page.getByRole('link', { name: /All cards/ }).tap()
  await touch(page, card(page, /Sol Ring/), { forMs: 700 })
  await expect(mark(page, /Sol Ring/)).toBeChecked()
  await isSelected(page, '2 cards')
  expect(await page.evaluate(() => sessionStorage.getItem('menu'))).not.toBe('true')
  await mark(page, /Lightning Bolt/).tap()
  await isSelected(page, '5 cards')
  await mark(page, /Bloodbraid Elf/).tap()
  await mark(page, /Bloodbraid Elf/).tap()
  await isSelected(page, '5 cards')
  await expect(panel(page)).toBeHidden()

  await bar(page).getByRole('button', { name: 'Remove' }).tap()
  await expect(page.getByText('Removed 5 cards')).toBeVisible()
  await expect(bar(page)).toBeHidden()
  await expect(inMain(page, '1 card, €0.35')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).tap()
  await expect(card(page, /3× Lightning Bolt/)).toBeVisible()
  expect(await app.removeAll()).toEqual(before)
})

test('does not select while scrolling, and the back button ends the selection first', async ({
  page,
  app,
  isMobile,
}) => {
  test.skip(!isMobile, 'needs a touch screen')
  await addMany(app, 60)
  await page.goto('/collections')
  await page.getByRole('link', { name: /All cards/ }).tap()
  await touch(page, card(page, /Card 50\b/), { forMs: 700, moveBy: -60 })
  await expect(bar(page)).toBeHidden()

  await touch(page, card(page, /Card 30\b/), { forMs: 700 })
  await isSelected(page, '1 card')
  await expect(mark(page, /Card 30\b/)).toBeInViewport({ ratio: 1 })
  const position = await page.evaluate(() => scrollY)
  await page.goBack()
  await expect(bar(page)).toBeHidden()
  await expect(card(page, /Card 30\b/)).toBeVisible()
  expect(await page.evaluate(() => scrollY)).toBe(position)
  await page.goBack()
  await expect(page).toHaveURL(/\/collections$/)
})

test('selects everything that matches the search, also what is not loaded yet', async ({ page, app }) => {
  await addMany(app, 150, { quantity: 2 })
  await app.add('Sol Ring')
  await page.goto('/collections/all?q=card')
  await page.getByRole('button', { name: 'Select cards' }).click()
  await isSelected(page, '0 cards')
  await expect(bar(page).getByRole('button', { name: 'Remove' })).toBeDisabled()
  await bar(page).getByRole('button', { name: 'Select all' }).click()
  await isSelected(page, '300 cards')
  await mark(page, /Card 149\b/).click()
  await isSelected(page, '298 cards')

  await search(page).fill('sol')
  await mark(page, /Sol Ring/).click()
  await isSelected(page, '299 cards')
  await bar(page).getByRole('button', { name: 'Remove' }).click()
  const question = page.getByRole('dialog', { name: 'Remove 299 cards?' })
  await question.getByRole('button', { name: 'Cancel' }).click()
  await isSelected(page, '299 cards')
  await bar(page).getByRole('button', { name: 'Remove' }).click()
  await question.getByRole('button', { name: 'Remove cards' }).click()
  await expect(page.getByText('Removed 299 cards')).toBeVisible()
  expect(await app.copies()).toHaveLength(1)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card(page, /Sol Ring/)).toBeVisible()
  expect(await app.copies()).toHaveLength(151)
})

test('selects by holding with the mouse, and Escape leaves the open card alone', async ({ page, app, isMobile }) => {
  test.skip(isMobile, 'needs a mouse')
  await addMany(app, 3)
  await page.goto('/collections/all')
  await card(page, /Card 0\b/).click()
  await expect(panel(page)).toBeVisible()
  await card(page, /Card 1\b/).hover()
  await page.mouse.down()
  await expect(mark(page, /Card 1\b/)).toBeChecked()
  await page.mouse.up()
  await expect(mark(page, /Card 1\b/)).toBeChecked()
  await mark(page, /Card 1\b/).click()
  await isSelected(page, '0 cards')
  await page.keyboard.press('Escape')
  await expect(bar(page)).toBeHidden()
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
})

test('ends the selection when another collection opens', async ({ page, app, isMobile }) => {
  test.skip(isMobile, 'phones have no sidebar')
  await app.add('Lightning Bolt')
  await app.createCollection('Binder', { pinned: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/collections/0')
  await page.getByRole('button', { name: 'Select cards' }).click()
  await mark(page, /Lightning Bolt/).click()
  await isSelected(page, '1 card')
  await page.getByRole('navigation', { name: 'Pinned' }).getByRole('link', { name: 'Binder' }).click()
  await expect(page.getByRole('heading', { name: 'Binder' })).toBeVisible()
  await expect(bar(page)).toBeHidden()
})

test('selects rows of the table with the keyboard', async ({ page, app, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard')
  await addMany(app, 8)
  await page.goto('/collections/0?view=table&sort=name&desc=false')
  await page.getByRole('button', { name: 'Select cards' }).focus()
  await page.keyboard.press('Enter')
  const row = (index: number) => mark(page, new RegExp(`Card ${index},`))
  await row(1).focus()
  await page.keyboard.press('Space')
  await expect(row(1)).toBeChecked()
  await row(5).click({ modifiers: ['Shift'] })
  await isSelected(page, '5 cards')
  await row(3).click()
  await isSelected(page, '4 cards')
  await expect(row(3)).not.toBeChecked()
  await expect(panel(page)).toBeHidden()

  await bar(page).getByRole('button', { name: 'Select none' }).click()
  await isSelected(page, '0 cards')
  await page.keyboard.press('Escape')
  await expect(bar(page)).toBeHidden()
  await expect(page.getByRole('button', { name: 'Select cards' })).toBeFocused()
  await card(page, /^Card 1$/).click()
  await expect(panel(page)).toBeVisible()
})

test('keeps the selection when the server does not answer', async ({ page, app }) => {
  await app.add('Sol Ring', { quantity: 2 })
  await page.goto('/collections/all')
  await page.getByRole('button', { name: 'Select cards' }).click()
  await mark(page, /Sol Ring/).click()
  await page.route('**/api/entries/remove', (route) => route.abort())
  await bar(page).getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText(/The server does not answer/)).toBeVisible()
  await isSelected(page, '2 cards')
})

test('offers to bring cards back again when that did not work', async ({ page, app }) => {
  const binder = await app.createCollection('Binder')
  const before = await app.addLongAgo([['Sol Ring', { quantity: 2, collectionId: binder }]])
  await page.route('**/restore', (route) => route.abort())
  const bringBack = async () => {
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByText(/The server does not answer/)).toBeVisible()
    await page.unroute('**/restore')
    await page.getByRole('button', { name: 'Undo' }).click()
  }

  await page.goto('/collections/all')
  await page.getByRole('button', { name: 'Select cards' }).click()
  await mark(page, /Sol Ring/).click()
  await bar(page).getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText('Removed 2 cards')).toBeVisible()
  await bringBack()
  await expect(card(page, /2× Sol Ring/)).toBeVisible()
  expect(await app.copies()).toEqual(before.map(({ addedAt, ...copy }) => copy))

  await page.route('**/restore', (route) => route.abort())
  await page.goto(`/collections/${binder}`)
  await page.getByRole('button', { name: 'Actions for “Binder”' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('radio', { name: 'Delete the cards too' }).click()
  await page.getByRole('button', { name: 'Delete collection' }).click()
  await expect(page.getByText('Deleted “Binder”')).toBeVisible()
  await bringBack()
  await expect(page.getByRole('link', { name: /Binder .*cards?/ })).toBeVisible()
  expect(await app.removeAll()).toEqual(before)
})

test('moves cards to another collection and back', async ({ page, app }) => {
  const binder = await app.createCollection('Binder')
  const before = await app.addLongAgo([
    ['Lightning Bolt', { quantity: 3, collectionId: binder }],
    ['Sol Ring', { quantity: 2, collectionId: UNSORTED }],
  ])
  const places = async () => (await app.copies()).map(({ collectionId }) => collectionId)
  await page.goto('/collections')
  await page.getByRole('link', { name: /All cards/ }).click()
  await page.getByRole('button', { name: 'Select cards' }).click()
  await mark(page, /Lightning Bolt/).click()
  await bar(page).getByRole('button', { name: 'Move', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Move 3 cards' })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: /Unsorted/ })).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('button', { name: /Binder/ })).toBeHidden()
  await page.goBack()
  await expect(page.getByRole('dialog')).toBeHidden()
  await isSelected(page, '3 cards')

  await mark(page, /Sol Ring/).click()
  await bar(page).getByRole('button', { name: 'Move', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Move 5 cards' })
    .getByRole('button', { name: /Binder/ })
    .click()
  await expect(page.getByText('Moved 2 cards to “Binder”')).toBeVisible()
  await expect(bar(page)).toBeHidden()
  expect(await places()).toEqual([binder, binder])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(places).toEqual([binder, UNSORTED])
  expect(await app.removeAll()).toEqual(before)
})

test('moves a single card from its details', async ({ page, app }) => {
  const binder = await app.createCollection('Binder')
  await app.createCollection('Box')
  await app.add('Sol Ring', { quantity: 3, collectionId: binder })
  await app.add('Lightning Bolt', { collectionId: binder })
  await page.goto(`/collections/${binder}`)
  await card(page, /Sol Ring/).click()
  await panel(page).getByRole('button', { name: 'Move to another collection' }).click()
  const dialog = page.getByRole('dialog', { name: /^Move \d cards?$/ })
  await expect(dialog.getByRole('button', { name: /Binder/ })).toBeHidden()
  await dialog.getByRole('button', { name: 'Cards: one less' }).click()
  await dialog.getByRole('button', { name: /Box/ }).click()
  await expect(page.getByText('Moved 2 cards to “Box”')).toBeVisible()
  await expect(panel(page).getByRole('button', { name: 'Move to another collection' })).toHaveCount(2)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(panel(page).getByRole('button', { name: 'Move to another collection' })).toHaveCount(1)
  expect((await app.copies()).map(({ quantity }) => quantity).toSorted()).toEqual([1, 3])
})

test('starts with the open printing in the open collection and moves exactly that', async ({ page, app }) => {
  const oldBolt = SAMPLE_CARDS.find(({ set }) => set === 'lea') as ScryfallCard
  const binder = await app.createCollection('Binder')
  const box = await app.createCollection('Box')
  const trade = await app.createCollection('Trade')
  for (const collectionId of [binder, trade]) {
    await app.add(oldBolt, { collectionId, quantity: 2 })
    await app.add('Lightning Bolt', { collectionId })
  }
  const rows = (name: string) => panel(page).getByRole('list', { name }).getByRole('listitem')
  const places = async () =>
    (await app.copies())
      .filter(({ cardId }) => cardId === oldBolt.id)
      .map(({ collectionId, quantity }) => [collectionId, quantity])
      .toSorted()

  await page.goto(`/collections/${trade}?card=${oldBolt.id}`)
  await expect(panel(page).getByText('6× in your collection')).toBeVisible()
  await expect(rows('This printing')).toHaveText([/^TradeLEA/, /^BinderLEA/])
  await expect(rows('Other printings')).toHaveText([/^TradeCLU/, /^BinderCLU/])

  await panel(page).getByRole('button', { name: 'Choose finish, language and condition' }).click()
  await page.getByRole('list', { name: 'Collection' }).getByRole('button', { name: 'Binder' }).click()
  await expect(panel(page).getByRole('button', { name: 'Add to “Binder”' })).toBeVisible()
  await expect(rows('This printing')).toHaveText([/^TradeLEA/, /^BinderLEA/])

  await rows('This printing').first().getByRole('button', { name: 'Move to another collection' }).click()
  await page.getByRole('dialog', { name: 'Move 2 cards' }).getByRole('button', { name: /Box/ }).click()
  await expect(rows('This printing')).toHaveText([/^BinderLEA/, /^BoxLEA/])
  await expect(rows('Other printings')).toHaveText([/^TradeCLU/, /^BinderCLU/])
  expect(await places()).toEqual([
    [binder, 2],
    [box, 2],
  ])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(rows('This printing')).toHaveText([/^TradeLEA/, /^BinderLEA/])
  expect(await places()).toEqual([
    [binder, 2],
    [trade, 2],
  ])
})

test('keeps the fields of an entry on the screen when its row goes to another place', async ({ page, app }) => {
  for (let box = 1; box <= 9; box++)
    await app.add('Sol Ring', { collectionId: await app.createCollection(`Box ${box}`) })
  const trade = await app.createCollection('Trade')
  await app.createCollection('Unused')
  const { cardId } = await app.add('Sol Ring', { collectionId: trade })
  const rows = panel(page).getByRole('list', { name: 'This printing' }).getByRole('listitem')
  const collection = page.getByRole('combobox', { name: 'Collection', exact: true })
  const change = async (name: string) => {
    await collection.click()
    await page.getByRole('option', { name, exact: true }).click()
  }

  await page.goto(`/collections/${trade}?card=${cardId}`)
  await expect(rows.first()).toHaveText(/^Trade/)
  await expect(panel(page).getByRole('heading', { name: 'Other printings' })).toBeHidden()
  await rows.first().getByRole('button', { name: 'Edit entry' }).click()
  await change('Unused')
  await expect(rows.last()).toHaveText(/^Unused/)
  await expect(collection).toBeInViewport({ ratio: 1 })
  await change('Trade')
  await expect(rows.first()).toHaveText(/^Trade/)
  await expect(collection).toBeInViewport({ ratio: 1 })
})

test('moves only some copies of a card, and changes only some of them', async ({ page, app }) => {
  await app.createCollection('Binder')
  await app.add('Sol Ring', { quantity: 4, collectionId: UNSORTED })
  const copies = async () =>
    (await app.copies())
      .toSorted((one, other) => one.collectionId - other.collectionId || one.condition.localeCompare(other.condition))
      .map(({ collectionId, condition, quantity }) => {
        return `${quantity} ${collectionId === UNSORTED ? 'unsorted' : 'binder'} ${condition}`
      })

  await page.goto('/collections/all')
  await page.getByRole('button', { name: 'Select cards' }).click()
  await mark(page, /Sol Ring/).click()
  await bar(page).getByRole('button', { name: 'Move', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: /^Move \d cards?$/ })
  await expect(dialog.getByRole('button', { name: 'Cards: one more' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Cards: 4, enter a quantity' }).click()
  await dialog.getByRole('textbox', { name: 'Cards: quantity' }).fill('1')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Move 1 card' })).toBeVisible()
  await dialog.getByRole('button', { name: /Binder/ }).click()
  await expect(page.getByText('Moved 1 card to “Binder”')).toBeVisible()
  await expect(bar(page)).toBeHidden()
  expect(await copies()).toEqual(['3 unsorted near_mint', '1 binder near_mint'])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(copies).toEqual(['4 unsorted near_mint'])

  await card(page, /4× Sol Ring/).click()
  const change = async (field: string, value: string) => {
    await panel(page).getByRole('button', { name: 'Edit entry' }).last().click()
    await page.getByRole('button', { name: 'Cards: one less' }).click()
    await page.getByRole('combobox', { name: field }).click()
    await page.getByRole('option', { name: value, exact: true }).click()
    await expect(page.getByRole('combobox', { name: field })).toBeHidden()
  }
  await change('Condition', 'Played')
  expect(await copies()).toEqual(['1 unsorted near_mint', '3 unsorted played'])
  await expect(panel(page).getByRole('button', { name: 'Edit entry' })).toHaveCount(2)
  await change('Collection', 'Binder')
  expect(await copies()).toEqual(['1 unsorted near_mint', '1 unsorted played', '2 binder played'])
})

test('tags many cards at once and takes that back', async ({ page, app }) => {
  const { cardId } = await app.add('Sol Ring', { quantity: 3 })
  await app.add('Lightning Bolt')
  await app.add('Bloodbraid Elf')
  await app.changeTags([{ tag: 'Lent to Anna', isSet: true, cardIds: [cardId] }])
  const tags = async () => (await app.tags()).map(({ name, cards }) => `${name}: ${cards}`)

  await page.goto('/collections/all')
  await page.getByRole('button', { name: 'Select cards' }).click()
  await mark(page, /Sol Ring/).click()
  await mark(page, /Lightning Bolt/).click()
  await bar(page).getByRole('button', { name: 'Tag', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Tags for 4 cards' })
  await expect(dialog.getByRole('checkbox', { name: 'Lent to Anna' })).toHaveJSProperty('indeterminate', true)
  await dialog.getByRole('textbox', { name: 'Find a tag or create a new one' }).fill('For sale')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('checkbox', { name: 'For sale' })).toBeChecked()
  await dialog.getByRole('checkbox', { name: 'Lent to Anna' }).click()
  await dialog.getByRole('checkbox', { name: 'Lent to Anna' }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Changed the tags of 4 cards')).toBeVisible()
  await expect(dialog).toBeHidden()
  await isSelected(page, '4 cards')
  expect(await tags()).toEqual(['For sale: 4'])

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(tags).toEqual(['Lent to Anna: 3'])
})

test('copies into a deck only what its format allows', async ({ page, app }) => {
  const deck = await app.createDeck({ name: 'Burn', format: 'modern' })
  const oldBolt = SAMPLE_CARDS.find(({ set }) => set === 'lea') as ScryfallCard
  await app.changeDeck(deck, [{ cardId: oldBolt.id, section: 'side', quantity: 1 }])
  await app.add('Lightning Bolt', { quantity: 6 })
  await app.add('Bloodbraid Elf', { quantity: 2 })
  const inDeck = async () =>
    (await app.deck(deck)).list
      .map(({ section, quantity }) => ({ section, quantity }))
      .toSorted((one, other) => one.section.localeCompare(other.section) || one.quantity - other.quantity)

  await page.goto('/collections/all')
  await page.getByRole('button', { name: 'Select cards' }).click()
  await bar(page).getByRole('button', { name: 'Select all' }).click()
  await isSelected(page, '8 cards')
  await bar(page).getByRole('button', { name: 'Copy to deck' }).click()
  const dialog = page.getByRole('dialog', { name: 'Copy 8 cards to a deck' })
  await dialog.getByRole('button', { name: /Burn/ }).click()
  const message = 'Copied 5 cards to “Burn”. Left out 3 cards, because Modern allows no more copies.'
  await expect(page.getByText(message)).toBeVisible()
  await isSelected(page, '8 cards')
  expect(await inDeck()).toEqual([
    { section: 'main', quantity: 2 },
    { section: 'main', quantity: 3 },
    { section: 'side', quantity: 1 },
  ])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(inDeck).toEqual([{ section: 'side', quantity: 1 }])

  await bar(page).getByRole('button', { name: 'Copy to deck' }).click()
  await dialog.getByRole('textbox', { name: 'Name of the new deck' }).fill('Everything')
  await dialog.getByRole('button', { name: 'Create and copy' }).click()
  await expect(page.getByText('Copied 8 cards to “Everything”')).toBeVisible()
  await expect(inMain(page, '8 cards, €6.04')).toBeVisible()
})
