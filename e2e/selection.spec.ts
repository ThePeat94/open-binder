import type { DatabaseSync } from 'node:sqlite'
import type { Locator, Page } from '@playwright/test'
import { addEntry, createCollection, updateCollection } from '../server/collections.ts'
import { changeDeck, createDeck } from '../server/decks.ts'
import { changeTags, listTags } from '../server/tags.ts'
import { insertCards, scryfallCard } from '../server/testing/cards.ts'
import { type NewEntry, newEntrySchema, UNSORTED } from '../shared/collections.ts'
import { expect, inMain, panel, search, test } from './fixtures.ts'

const add = (db: DatabaseSync, name: string, input: Partial<NewEntry> = {}) => {
  const { id } = db.prepare('SELECT id FROM cards WHERE name = ? ORDER BY released_at DESC').get(name) as { id: string }
  return addEntry(db, newEntrySchema.parse({ cardId: id, ...input }))
}

/** One entry each for `count` cards from "Card 0" on, added in this order. */
const addMany = (db: DatabaseSync, count: number, input: Partial<NewEntry> = {}) => {
  const cards = Array.from({ length: count }, (_, index) => scryfallCard({ name: `Card ${index}` }))
  insertCards(db, cards)
  for (const { id } of cards) addEntry(db, newEntrySchema.parse({ cardId: id, ...input }))
}

const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#775"/></svg>'

const allEntries = (db: DatabaseSync) => db.prepare('SELECT * FROM entries ORDER BY card_id, finish').all()
const withoutId = (entries: ReturnType<typeof allEntries>) => entries.map(({ id: _, ...entry }) => entry)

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

test('selects cards by holding one and brings removed cards back', async ({ page, db, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen')
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: PICTURE }),
  )
  await page.addInitScript(() => {
    addEventListener('contextmenu', (event) =>
      setTimeout(() => sessionStorage.setItem('menu', `${!event.defaultPrevented}`)),
    )
  })
  add(db, 'Lightning Bolt', { quantity: 3 })
  add(db, 'Sol Ring', { quantity: 2, finish: 'foil', language: 'de', condition: 'played' })
  add(db, 'Bloodbraid Elf')
  db.exec("UPDATE entries SET added_at = '2020-01-0' || id")
  const before = allEntries(db)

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
  expect(withoutId(allEntries(db))).toEqual(withoutId(before))
})

test('does not select while scrolling, and the back button ends the selection first', async ({
  page,
  db,
  isMobile,
}) => {
  test.skip(!isMobile, 'needs a touch screen')
  addMany(db, 60)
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

test('selects everything that matches the search, also what is not loaded yet', async ({ page, db }) => {
  addMany(db, 150, { quantity: 2 })
  add(db, 'Sol Ring')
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
  expect(allEntries(db)).toHaveLength(1)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card(page, /Sol Ring/)).toBeVisible()
  expect(allEntries(db)).toHaveLength(151)
})

test('selects by holding with the mouse, and Escape leaves the open card alone', async ({ page, db, isMobile }) => {
  test.skip(isMobile, 'needs a mouse')
  addMany(db, 3)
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

test('ends the selection when another collection opens', async ({ page, db, isMobile }) => {
  test.skip(isMobile, 'phones have no sidebar')
  add(db, 'Lightning Bolt')
  updateCollection(db, createCollection(db, 'Binder').id, { pinned: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/collections/0')
  await page.getByRole('button', { name: 'Select cards' }).click()
  await mark(page, /Lightning Bolt/).click()
  await isSelected(page, '1 card')
  await page.getByRole('navigation', { name: 'Pinned' }).getByRole('link', { name: 'Binder' }).click()
  await expect(page.getByRole('heading', { name: 'Binder' })).toBeVisible()
  await expect(bar(page)).toBeHidden()
})

test('selects rows of the table with the keyboard', async ({ page, db, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard')
  addMany(db, 8)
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

test('keeps the selection when the server does not answer', async ({ page, db }) => {
  add(db, 'Sol Ring', { quantity: 2 })
  await page.goto('/collections/all')
  await page.getByRole('button', { name: 'Select cards' }).click()
  await mark(page, /Sol Ring/).click()
  await page.route('**/api/entries/remove', (route) => route.abort())
  await bar(page).getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByText(/The server does not answer/)).toBeVisible()
  await isSelected(page, '2 cards')
})

test('moves cards to another collection and back', async ({ page, db }) => {
  const binder = createCollection(db, 'Binder')
  add(db, 'Lightning Bolt', { quantity: 3, collectionId: binder.id })
  add(db, 'Sol Ring', { quantity: 2, collectionId: UNSORTED })
  db.exec("UPDATE entries SET added_at = '2020-01-0' || id")
  const before = allEntries(db)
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
  expect(db.prepare('SELECT DISTINCT collection_id AS id FROM entries').all()).toEqual([{ id: binder.id }])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => withoutId(allEntries(db))).toEqual(withoutId(before))
})

test('moves only some copies of a card, and changes only some of them', async ({ page, db }) => {
  createCollection(db, 'Binder')
  add(db, 'Sol Ring', { quantity: 4, collectionId: UNSORTED })
  const copies = () =>
    db
      .prepare('SELECT collection_id AS id, condition, quantity FROM entries ORDER BY collection_id, condition')
      .all()
      .map(({ id, condition, quantity }) => `${quantity} ${id === UNSORTED ? 'unsorted' : 'binder'} ${condition}`)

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
  expect(copies()).toEqual(['3 unsorted near_mint', '1 binder near_mint'])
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
  expect(copies()).toEqual(['1 unsorted near_mint', '3 unsorted played'])
  await expect(panel(page).getByRole('button', { name: 'Edit entry' })).toHaveCount(2)
  await change('Collection', 'Binder')
  expect(copies()).toEqual(['1 unsorted near_mint', '1 unsorted played', '2 binder played'])
})

test('tags many cards at once and takes that back', async ({ page, db }) => {
  const { cardId } = add(db, 'Sol Ring', { quantity: 3 })
  add(db, 'Lightning Bolt')
  add(db, 'Bloodbraid Elf')
  changeTags(db, [{ tag: 'Lent to Anna', isSet: true, cardIds: [cardId] }])
  const tags = () => listTags(db).map(({ name, cards }) => `${name}: ${cards}`)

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
  expect(tags()).toEqual(['For sale: 4'])

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(tags).toEqual(['Lent to Anna: 3'])
})

test('copies into a deck only what its format allows', async ({ page, db }) => {
  const deck = createDeck(db, { name: 'Burn', format: 'modern' })
  const bolts = db.prepare("SELECT id FROM cards WHERE name = 'Lightning Bolt' ORDER BY released_at").all()
  changeDeck(db, deck.id, [{ cardId: String(bolts[0]?.id), section: 'side', quantity: 1 }])
  add(db, 'Lightning Bolt', { quantity: 6 })
  add(db, 'Bloodbraid Elf', { quantity: 2 })
  const inDeck = () => db.prepare('SELECT section, quantity FROM deck_cards ORDER BY section, quantity').all()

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
  expect(inDeck()).toEqual([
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
