import type { Locator, Page } from '@playwright/test'
import { UNSORTED } from '../src/shared/collections.ts'
import { scryfallCard } from './cards.ts'
import { expect, goTo, inMain, panel, search, test } from './fixtures.ts'

/** The names stand on the tiles, and a second time beside the ring with the shares. */
const tile = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`${name} .*cards?`) })
const shares = (page: Page) => page.getByRole('region', { name: 'Shares' })

const createCollection = async (page: Page, name: string) => {
  await page.goto('/collections')
  await page.getByRole('button', { name: 'New collection' }).click()
  const dialog = page.getByRole('dialog', { name: 'New collection' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill(name)
  await dialog.getByRole('button', { name: 'Create collection' }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}

test('collects cards from the search to the collection page', async ({ page }) => {
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await panel(page).getByRole('button', { name: 'Add to your collection' }).click()
  await expect(panel(page).getByText('1× in your collection')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Lightning Bolt: one more' }).click()
  await expect(panel(page).getByText('2× in your collection')).toBeVisible()

  await panel(page).getByRole('button', { name: 'Choose finish, language and condition' }).click()
  await page.getByRole('combobox', { name: 'Finish' }).click()
  await page.getByRole('option', { name: 'Foil' }).click()
  await page.keyboard.press('Escape')
  await panel(page).getByRole('button', { name: 'Add to your collection' }).click()
  await expect(panel(page).getByText('3× in your collection')).toBeVisible()

  await panel(page).getByRole('button', { name: 'Close' }).click()
  await goTo(page, 'Collections')
  await expect(page.getByRole('link', { name: /All cards/ })).toContainText('3 cards')
  await expect(shares(page)).toBeHidden()
  await page.getByRole('link', { name: /Unsorted/ }).click()
  await expect(inMain(page, '3 cards, €3.18')).toBeVisible()
  await page.getByRole('button', { name: 'Show as a table' }).click()
  await page.getByRole('button', { name: 'Lightning Bolt: one less' }).click()
  await expect(inMain(page, '2 cards, €2.29')).toBeVisible()
  await page.getByRole('button', { name: 'Lightning Bolt: 1, enter a quantity' }).first().click()
  await page.getByRole('textbox', { name: 'Lightning Bolt: quantity' }).fill('8')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main').getByText(/^9 cards/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lightning Bolt: 8, enter a quantity' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove Lightning Bolt' }).click()
  await expect(page.getByText('Removed 1 card')).toBeVisible()
  await expect(page.getByRole('main').getByText(/^8 cards/)).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('main').getByText(/^9 cards/)).toBeVisible()
})

test('opens a collection as pictures and keeps the table once it is chosen', async ({ page, app }) => {
  await app.add('Sol Ring', { quantity: 3 })
  await app.add('Sol Ring', { finish: 'foil', language: 'de', condition: 'played' })
  await page.goto('/collections')
  await page.getByRole('link', { name: /All cards/ }).click()
  await expect(page.getByRole('button', { name: /3× Sol Ring €1\.10 Unsorted$/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /1× Sol Ring .*Foil DE PL Unsorted$/ })).toBeVisible()
  await expect(page.getByRole('table')).toBeHidden()

  await page.getByRole('button', { name: 'Show as a table' }).click()
  await expect(page).toHaveURL(/\/collections\/all\?view=table$/)
  await page.reload()
  await expect(page.getByRole('table')).toBeVisible()

  await goTo(page, 'Collections')
  await expect(page.getByRole('table')).toBeHidden()
  await page.goBack()
  await expect(page.getByRole('table')).toBeVisible()
  await page.getByRole('button', { name: 'Show as pictures' }).click()
  await expect(page).toHaveURL(/\/collections\/all$/)
  await expect(page.getByRole('table')).toBeHidden()
})

test('stays at the same card in a long collection when it opens and closes', async ({ page, app }) => {
  const cards = Array.from({ length: 60 }, (_, index) => scryfallCard({ name: `Card ${index}` }))
  await app.addCards(cards)
  for (const card of cards) await app.add(card)
  await app.add('Card 20', { finish: 'foil' })

  for (const view of ['', '&view=table']) {
    await page.goto(`/collections/0?sort=name${view}`)
    const card = page.locator('[data-card]', { hasText: 'Card 20' }).last()
    await card.click()
    await expect(panel(page)).toBeVisible()
    await expect(card).toBeInViewport({ ratio: 1 })
    await panel(page).getByRole('button', { name: 'Close' }).click()
    await expect(panel(page)).toBeHidden()
    await expect(card).toBeInViewport({ ratio: 1 })
  }
})

test('sorts into groups with a heading that counts all of their cards', async ({ page, app }) => {
  const cards = [
    ...Array.from({ length: 70 }, (_, index) => scryfallCard({ name: `Bear ${index}`, type_line: 'Creature — Bear' })),
    scryfallCard({ name: 'Forest', type_line: 'Basic Land — Forest' }),
  ]
  await app.addCards(cards)
  for (const card of cards) await app.add(card, { quantity: 2 })
  await page.goto('/collections/all')
  await page.getByRole('combobox', { name: 'Sort by' }).click()
  await page.getByRole('option', { name: 'Card type' }).click()
  await expect(page).toHaveURL(/sort=type/)
  const headings = page.getByRole('main').getByRole('heading', { level: 2 })
  await expect(headings).toHaveText(['Creatures140 cards'])
  await page.getByRole('main').getByRole('listitem').last().scrollIntoViewIfNeeded()
  await expect(headings).toHaveText(['Creatures140 cards', 'Lands2 cards'])

  await page.getByRole('button', { name: 'Show as a table' }).click()
  await expect(page.getByRole('rowheader')).toHaveText(['Creatures140 cards', 'Lands2 cards'])
  await search(page).fill('forest')
  await expect(page.getByRole('rowheader')).toHaveText(['Lands2 cards'])
})

test('keeps the headings of the old order until the new one is there', async ({ page, app }) => {
  await app.add('Sol Ring')
  let answer = () => {}
  const isAnswered = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route(/api\/entries\?.*sort=cmc/, async (route) => {
    await isAnswered
    await route.continue()
  })
  await page.goto('/collections/all?sort=type&desc=false')
  const headings = page.getByRole('main').getByRole('heading', { level: 2 })
  await expect(headings).toHaveText(['Artifacts1 card'])
  await page.getByRole('combobox', { name: 'Sort by' }).click()
  await page.getByRole('option', { name: 'Mana value' }).click()
  await expect(page).toHaveURL(/sort=cmc/)
  await expect(headings).toHaveText(['Artifacts1 card'])
  answer()
  await expect(headings).toHaveText(['Mana value 11 card'])
})

test('adds all unsorted cards to a new collection and takes that back', async ({ page, app }) => {
  await app.add('Sol Ring', { quantity: 3 })
  await page.goto('/collections')
  await page.getByRole('link', { name: /Unsorted/ }).click()
  await page.getByRole('button', { name: 'Add all to a collection' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add 3 cards' })
  await dialog.getByRole('textbox', { name: 'Name of the new collection' }).fill('Binder')
  await dialog.getByRole('button', { name: 'Create and add' }).click()
  await expect(page.getByText('Added 3 cards to “Binder”')).toBeVisible()
  await expect(page.getByText('There is nothing left to sort here.')).toBeVisible()

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Add all to a collection' })).toBeVisible()
  await page.getByRole('button', { name: 'Add all to a collection' }).click()
  await dialog.getByRole('button', { name: /Binder/ }).click()
  await goTo(page, 'Collections')
  await expect(tile(page, 'Binder')).toContainText('3 cards')
  await expect(page.getByRole('link', { name: /Unsorted/ })).toBeHidden()
})

test('creates, edits, pins and deletes a collection', async ({ page, app }) => {
  await createCollection(page, 'Binder')
  await app.add('Sol Ring')
  const { cardId: elf } = await app.add('Bloodbraid Elf')

  await page.reload()
  await page.getByRole('button', { name: 'Actions for “Binder”' }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit collection' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Red binder')
  await dialog.getByRole('radio', { name: 'Red', exact: true }).click()
  await expect(dialog.getByRole('radio', { name: 'The most valuable card' })).toBeChecked()
  await dialog.getByRole('radio', { name: 'Bloodbraid Elf' }).click()
  await dialog.getByRole('textbox', { name: 'Note' }).fill('On the shelf')
  await dialog.getByRole('switch', { name: 'Pinned' }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Red binder' })).toBeVisible()
  const changed = { name: 'Red binder', color: 'red', note: 'On the shelf', pinned: true, coverCardId: elf }
  expect(await app.collections()).toMatchObject([changed])

  await page.getByRole('button', { name: 'Actions for “Red binder”' }).click()
  await page.getByRole('menuitem', { name: 'Unpin' }).click()
  await expect.poll(app.collections).toMatchObject([{ pinned: false }])
  await page.getByRole('button', { name: 'Actions for “Red binder”' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  const question = page.getByRole('dialog', { name: 'Delete “Red binder”?' })
  await expect(question).toContainText('It contains 2 cards.')
  await question.getByRole('button', { name: 'Delete collection' }).click()
  await expect(page.getByRole('heading', { name: 'Collections' })).toBeVisible()
  await tile(page, 'Unsorted').click()
  await expect(page.getByRole('heading', { name: 'Unsorted' })).toBeVisible()
  await expect(page.getByRole('main').getByText(/^2 cards/)).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('There is nothing left to sort here.')).toBeVisible()

  await goTo(page, 'Collections')
  await expect(tile(page, 'Red binder')).toContainText('2 cards')
  await page.getByRole('button', { name: 'Actions for “Red binder”' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await question.getByRole('radio', { name: 'Delete the cards too' }).click()
  await question.getByRole('button', { name: 'Delete collection' }).click()
  await expect(page.getByRole('heading', { name: 'Your first collection' })).toBeVisible()
  expect(await app.copies()).toEqual([])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(tile(page, 'Red binder')).toContainText('2 cards')
})

test('shows the note and the cover of a collection and adds the cards found from there to it', async ({
  page,
  app,
}) => {
  const printing = scryfallCard({ name: 'Elvish Mystic', artist: 'Wesley Burt' })
  await app.addCards([printing])
  const id = await app.createCollection('Binder', { note: 'On the shelf', coverCardId: printing.id })
  await page.goto(`/collections/${id}`)
  await expect(inMain(page, 'On the shelf')).toBeVisible()
  await expect(inMain(page, 'Art: Wesley Burt')).toBeVisible()
  await expect(inMain(page, 'No cards yet. Scan some, look them up or import a list.')).toBeVisible()

  await page.getByRole('link', { name: 'Find cards' }).click()
  await search(page).fill('sol ring')
  await page.getByRole('button', { name: /^Sol Ring/ }).click()
  await panel(page).getByRole('button', { name: 'Add to “Binder”' }).click()
  await expect(panel(page).getByText('1× in your collection')).toBeVisible()
  await page.goto(`/collections/${id}?q=bolt`)
  await page.getByRole('link', { name: 'Search in every card there is' }).click()
  await expect(page.getByRole('button', { name: /^Lightning Bolt/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Adds to Binder' })).toBeVisible()

  await goTo(page, 'Collections')
  await page.getByRole('button', { name: 'Actions for “Binder”' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete collection' }).click()
  await expect(page.getByText('Deleted “Binder”')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(tile(page, 'Binder')).toBeVisible()
  await goTo(page, 'Cards')
  await expect(page.getByRole('button', { name: 'Adds to Binder' })).toBeVisible()
})

test('adds to the chosen collection even before the collections have loaded', async ({ page, app }) => {
  await app.createCollection('Older one')
  const id = await app.createCollection('Binder')
  await page.goto(`/collections/${id}`)
  await page.getByRole('link', { name: 'Find cards' }).click()
  let answer = () => {}
  const waiting = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route('**/api/collections', async (route) => {
    await waiting
    await route.continue()
  })
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: 'Add Lightning Bolt' }).click()
  await expect(page.getByText('“Binder” now has 1× Lightning Bolt.')).toBeVisible()
  answer()
})

const MANABOX = `Binder Name,Binder Type,Name,Set code,Set name,Collector number,Foil,Quantity,ManaBox ID,Condition,Language
Hobbit,binder,Sol Ring,BLC,Bloomburrow Commander,,normal,4,1,near_mint,de
Hobbit,binder,Sol Rign,XXX,,,normal,1,2,near_mint,de
Rares,binder,Lightning Bolt,CLU,Ravnica: Clue Edition,,foil,2,3,near_mint,en
Wishlist,list,Bloodbraid Elf,ARB,Alara Reborn,,normal,3,4,near_mint,en`

const manaBoxFile = { name: 'ManaBox_Collection.csv', mimeType: 'text/csv', buffer: Buffer.from(MANABOX) }

const importDialog = (page: Page) => page.getByRole('dialog', { name: 'Import cards' })

const chooseManaBoxFile = async (page: Page) => {
  await page.goto('/collections')
  await page.getByRole('button', { name: 'Import cards' }).click()
  await importDialog(page).locator('input[type=file]').setInputFiles(manaBoxFile)
  await expect(importDialog(page).getByText('9 cards from ManaBox')).toBeVisible()
}

test('says that a change may be saved when no answer comes, and shows what the server has', async ({ page, app }) => {
  await app.add('Lightning Bolt')
  await page.clock.install()
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await expect(panel(page).getByText('1× in your collection')).toBeVisible()
  await page.route('**/api/entries/*', async (route) => {
    await route.fetch({ headers: { ...route.request().headers(), 'sec-fetch-site': 'same-origin' } })
  })
  await panel(page).getByRole('button', { name: 'Lightning Bolt: one more' }).click()
  await expect(async () => expect((await app.copies())[0]?.quantity).toBe(2)).toPass()
  const message = page.getByText(/^The server does not answer.*Your change may have been saved anyway/)
  await page.clock.fastForward(9000)
  await expect(message).toBeHidden()
  await page.clock.fastForward(1000)
  await expect(message).toBeVisible()
  await expect(panel(page).getByText('2× in your collection')).toBeVisible()
})

test('says at once when a change cannot be sent without a connection', async ({ page, app, context }) => {
  await app.add('Lightning Bolt')
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await expect(panel(page).getByText('1× in your collection')).toBeVisible()
  await context.setOffline(true)
  await panel(page).getByRole('button', { name: 'Lightning Bolt: one more' }).click()
  await expect(page.getByText(/^The server does not answer/)).toBeVisible()
  await context.setOffline(false)
  await expect(panel(page).getByText('1× in your collection')).toBeVisible()
})

test('finds, sorts and pins collections', async ({ page, app }) => {
  for (const [name, quantity] of [
    ['Commander box', 1],
    ['Red binder', 3],
    ['Trade binder', 2],
  ] as const) {
    await app.add('Sol Ring', { quantity, collectionId: await app.createCollection(name) })
  }
  await page.goto('/collections')
  const names = page.getByRole('main').getByRole('link', { name: /cards?/ })
  await expect(names).toContainText(['All cards', 'Commander box', 'Red binder', 'Trade binder'])
  await page.getByRole('combobox', { name: 'Sort by' }).click()
  await page.getByRole('option', { name: 'Number of cards' }).click()
  await expect(names).toContainText(['All cards', 'Red binder', 'Trade binder', 'Commander box'])
  await page.getByRole('button', { name: 'Actions for “Commander box”' }).click()
  await page.getByRole('menuitem', { name: 'Pin' }).click()
  await expect(names).toContainText(['All cards', 'Commander box', 'Red binder', 'Trade binder'])

  await page.getByRole('searchbox', { name: 'Search collections' }).fill('binder')
  await expect(names).toContainText(['All cards', 'Red binder', 'Trade binder'])
  await page.getByRole('button', { name: 'Show as a list' }).click()
  await tile(page, 'Red binder').click()
  await expect(page.getByRole('heading', { name: 'Red binder' })).toBeVisible()
  await page.goBack()
  await expect(names).toContainText(['All cards', 'Red binder', 'Trade binder'])
  await expect(page.getByRole('button', { name: 'Show as tiles' })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search collections' }).fill('green')
  await page.getByRole('button', { name: 'Show all collections' }).click()
  await expect(names).toHaveCount(4)
})

test('keeps the cursor in its place while searching for a collection', async ({ page, app }) => {
  await app.add('Sol Ring')
  await page.goto('/collections')
  const field = page.getByRole('searchbox', { name: 'Search collections' })
  await field.fill('red binder')
  await field.evaluate((input: HTMLInputElement) => input.setSelectionRange(3, 3))
  await field.pressSequentially('dish')
  await expect(field).toHaveValue('reddish binder')
  await expect(page).toHaveURL(/q=reddish/)
})

test('the tables fit on a phone', async ({ page, app, isMobile }) => {
  test.skip(!isMobile, 'needs a small screen')
  const card = scryfallCard({ name: 'Assault // Battery', mana_cost: '{3}{R}{R} // {3}{G}{G}' })
  await app.addCards([card])
  const id = await app.createCollection('Everything from my old school days and the attic')
  await app.add(card, { collectionId: id, quantity: 12 })
  for (const path of ['/collections/all?view=table', `/collections/${id}?view=table`, '/cards?q=assault&view=table']) {
    await page.goto(path)
    await expect(page.getByRole('button', { name: /^Assault/ }).first()).toBeVisible()
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 800 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(width)
    }
  }
})

test('imports the binders of ManaBox as collections and takes them back', async ({ page }) => {
  await chooseManaBoxFile(page)
  const dialog = importDialog(page)
  await expect(dialog.getByRole('checkbox', { name: /Hobbit/ })).toBeChecked()
  await expect(dialog.getByRole('checkbox', { name: /Wishlist/ })).not.toBeChecked()
  await expect(dialog.getByText('One line was left out')).toBeVisible()
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Sol Rign' })).toContainText('Unknown card.')
  await dialog.getByRole('button', { name: 'Import 6 cards' }).click()
  await expect(page.getByText('Imported 6 cards')).toBeVisible()
  await expect(tile(page, 'Hobbit')).toContainText('4 cards')
  await expect(tile(page, 'Rares')).toContainText('2 cards')

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { name: 'Your first collection' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Hobbit/ })).toBeHidden()
})

test('shows how much each collection makes up and opens it from the ring', async ({ page, app, isMobile }) => {
  await app.importList(MANABOX)
  await page.goto('/collections')
  const [hobbit, rares] = ['Hobbit', 'Rares'].map((name) => shares(page).getByRole('link', { name })) as [
    Locator,
    Locator,
  ]
  await expect(hobbit).toContainText('67%')
  await expect(rares).toContainText('33%')

  const placeInSection = () =>
    rares.evaluate(
      (row) => row.getBoundingClientRect().top - (row.closest('section')?.getBoundingClientRect().top ?? 0),
    )
  const place = await placeInSection()
  await page.getByRole('radiogroup', { name: 'Shares by' }).getByText('Value').click()
  await expect(hobbit).toContainText('61%')
  await expect(rares).toContainText('39%')
  expect(await placeInSection()).toBe(place)
  await page.reload()
  await expect(hobbit).toContainText('61%')

  const ring = shares(page).locator('svg', { has: page.locator('a') })
  const sliceOfRares = { position: { x: 25, y: 57 } }
  if (isMobile) {
    await ring.tap(sliceOfRares)
    await expect(rares).toHaveAttribute('data-highlighted')
    await ring.tap(sliceOfRares)
  } else {
    await ring.hover(sliceOfRares)
    await expect(rares).toHaveAttribute('data-highlighted')
    await ring.click(sliceOfRares)
  }
  await expect(page.getByRole('heading', { name: 'Rares' })).toBeVisible()
})

test('counts nothing twice when the same file is imported again', async ({ page, app }) => {
  await app.importList(MANABOX)
  await chooseManaBoxFile(page)
  const dialog = importDialog(page)
  await expect(dialog.getByRole('button', { name: 'All cards are already there' })).toBeDisabled()
  await dialog.getByRole('checkbox', { name: /Wishlist/ }).check()
  await expect(dialog.getByRole('button', { name: 'Import 3 cards' })).toBeEnabled()
  await dialog.getByRole('checkbox', { name: /existing cards/ }).uncheck()
  await expect(dialog.getByRole('button', { name: 'Import 9 cards' })).toBeEnabled()
})

test('takes over the dates when a file is imported again', async ({ page, app }) => {
  await app.importList(MANABOX)
  const before = await app.entries()
  await page.goto('/collections')
  await page.getByRole('button', { name: 'Import cards' }).click()
  const [header, ...rows] = MANABOX.split('\n')
  const dated = [`${header},Added`, ...rows.map((row) => `${row},2026-11-20T18:30:00.000Z`)].join('\n')
  await importDialog(page)
    .locator('input[type=file]')
    .setInputFiles({ ...manaBoxFile, buffer: Buffer.from(dated) })
  await expect(importDialog(page).getByText('The earlier date from the file counts for 6 cards.')).toBeVisible()
  await importDialog(page).getByRole('button', { name: 'Take over the dates' }).click()
  await expect(page.getByText('Took over the date of 6 cards')).toBeVisible()
  expect(await app.entries()).toEqual(before)
  await page.getByRole('radiogroup', { name: 'What the curve shows' }).getByText('Cards').click()
  const cards = page.getByRole('slider', { name: 'Cards over time' })
  await cards.press('Home')
  await expect(cards).toHaveAttribute('aria-valuetext', '19 Nov 2026, In total 0 cards')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(cards).not.toHaveAttribute('aria-valuetext', /19 Nov 2026/)
})

test('imports a pasted list into a new collection', async ({ page }) => {
  await page.goto('/collections')
  await page.getByRole('button', { name: 'Import cards' }).click()
  const dialog = importDialog(page)
  await dialog.getByRole('textbox', { name: 'Or paste a list' }).fill('Hello')
  await dialog.getByRole('button', { name: 'Check the list' }).click()
  await expect(dialog.getByRole('alert')).toContainText('There is no known card in it.')
  await dialog.getByRole('button', { name: 'Back' }).click()
  await dialog.getByRole('textbox', { name: 'Or paste a list' }).fill('2 Sol Ring\n1 Lightning Bolt *F*')
  await dialog.getByRole('button', { name: 'Check the list' }).click()
  await dialog.getByRole('combobox', { name: 'Where should the cards go?' }).click()
  await page.getByRole('option', { name: 'New collection…' }).click()
  await expect(dialog.getByRole('button', { name: 'Import 3 cards' })).toBeDisabled()
  await dialog.getByRole('textbox', { name: 'Name of the new collection' }).fill('Box')
  await dialog.getByRole('button', { name: 'Import 3 cards' }).click()
  await expect(tile(page, 'Box')).toContainText('3 cards')
})

test('imports into an open collection and exports it', async ({ page }) => {
  await createCollection(page, 'Binder')
  await page.getByRole('button', { name: 'Import cards' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import into “Binder”' })
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'cards.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from([0x50, 0x4b, 3, 4, 20, 0]),
  })
  await expect(dialog.getByRole('alert')).toContainText('This is not a text file.')
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'cards.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Quantity,Name\n4,Sol Ring'),
  })
  await dialog.getByRole('button', { name: 'Import 4 cards' }).click()
  await expect(inMain(page, '4 cards, €4.40')).toBeVisible()
  await page.getByRole('button', { name: 'Actions for “Binder”' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Export as CSV' }).click()
  expect((await download).suggestedFilename()).toContain('.csv')
})

test('tags a card and finds it by its tag', async ({ page }) => {
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  await panel(page).getByRole('combobox', { name: 'Tags' }).fill('Trade')
  await page.keyboard.press('Enter')
  await expect(panel(page).getByText('Trade', { exact: true })).toBeVisible()
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await search(page).fill('tag:trade')
  await expect(inMain(page, '1 card')).toBeVisible()
})

test('renames, joins and deletes tags', async ({ page, app }) => {
  const { cardId: ring } = await app.add('Sol Ring', { quantity: 3 })
  const { cardId: elf } = await app.add('Bloodbraid Elf')
  await app.changeTags([
    { tag: 'Trade', isSet: true, cardIds: [ring] },
    { tag: 'to trade', isSet: true, cardIds: [ring, elf] },
  ])
  await page.goto('/collections')
  await page.getByRole('link', { name: 'Trade 3', exact: true }).click()
  await expect(page.getByRole('button', { name: /Sol Ring/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Bloodbraid Elf/ })).toBeHidden()
  await page.goBack()

  await page.getByRole('link', { name: 'Manage tags' }).click()
  await page.getByRole('button', { name: 'Rename “to trade”' }).click()
  const dialog = page.getByRole('dialog', { name: 'Rename tag' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('trade')
  await expect(dialog.getByText('There is already a tag “Trade”. Both become one.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Join both' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('main').getByRole('listitem')).toHaveText(['Trade4 cards'])

  await page.getByRole('button', { name: 'Rename “Trade”' }).click()
  await dialog.getByRole('textbox', { name: 'Name' }).fill('For sale')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('link', { name: 'For sale' }).click()
  await expect(page.getByRole('button', { name: /Bloodbraid Elf/ })).toBeVisible()
  await page.goBack()
  await page.getByRole('button', { name: 'Delete “For sale”' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete tag' }).click()
  await page.getByRole('link', { name: 'Go to your cards' }).click()
  await expect(page.getByRole('main').getByText(/^4 cards/)).toBeVisible()
})

test('offers only the sets that are in the collection', async ({ page, app, isMobile }) => {
  const cardOf = (name: string, set: string, color: string) =>
    scryfallCard({ name, set, set_name: `${name} set`, colors: [color] })
  const [ant, bee, cat] = [cardOf('Ant', 'aaa', 'R'), cardOf('Bee', 'bbb', 'G'), cardOf('Cat', 'ccc', 'R')]
  await app.addCards([ant, bee, cat])
  const collectionId = await app.createCollection('Box')
  await app.add(ant, { collectionId, quantity: 3 })
  await app.add(bee, { collectionId })
  await app.add(cat, { collectionId: UNSORTED })

  await page.goto(`/collections/${collectionId}`)
  if (isMobile) await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('region', { name: 'Filters' })
  const sets = filters.getByRole('combobox', { name: 'Set' })
  await sets.click()
  await expect(page.getByRole('option')).toHaveText(['Ant set (AAA)3', 'Bee set (BBB)1'])
  await page.keyboard.press('Escape')
  await filters.getByRole('button', { name: 'Green' }).click()
  await sets.click()
  await expect(page.getByRole('option')).toHaveText(['Bee set (BBB)1'])
  await page.getByRole('option').click()
  await page.keyboard.press('Escape')
  await filters.getByRole('button', { name: 'Green' }).click()
  await filters.getByRole('switch', { name: 'Exclude: Set' }).click()
  await expect(search(page)).toHaveValue('-s=bbb')
  await expect(page.getByRole('main').getByText(/^3 cards/)).toBeVisible()
  await sets.click()
  await expect(page.getByRole('option')).toHaveText(['Ant set (AAA)3', 'Bee set (BBB)1'])
  await page.getByRole('option', { name: /Ant/ }).click()
  await expect(search(page)).toHaveValue('-s=bbb -s=aaa')
  await page.getByRole('option', { name: /Bee/ }).click()
  await page.keyboard.press('Escape')
  await expect(search(page)).toHaveValue('-s=aaa')

  await page.goto('/cards?q=ant')
  if (isMobile) await page.getByRole('button', { name: 'Filters', exact: true }).click()
  await sets.click()
  await expect(page.getByRole('option', { name: 'Cat set (CCC)', exact: true })).toBeVisible()
})
