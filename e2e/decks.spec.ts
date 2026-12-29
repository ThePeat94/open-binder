import type { DatabaseSync } from 'node:sqlite'
import type { Page } from '@playwright/test'
import { createDeckFromText } from '../server/deckImport.ts'
import { getDeck, updateDeck } from '../server/decks.ts'
import { newDeckSchema } from '../shared/decks.ts'
import { expect, goTo, inMain, panel, search, test } from './fixtures.ts'

const openMenu = (page: Page) => page.getByRole('button', { name: /^Actions for/ }).click()

async function menu(page: Page, item: string) {
  await openMenu(page)
  await page.getByRole('menuitem', { name: item, exact: true }).click()
}

async function compare(page: Page) {
  await openMenu(page)
  await page.getByRole('menuitemcheckbox', { name: 'Compare with collection' }).click()
}

const addDeck = (db: DatabaseSync, name: string, text = '') =>
  createDeckFromText(db, newDeckSchema.parse({ name, format: 'modern', text })).id

test('creates a deck and finds it in the overview', async ({ page }) => {
  await page.goto('/cards')
  await goTo(page, 'Decks')
  await page.getByRole('textbox', { name: 'Name of the new deck' }).fill('Burn')
  await page.getByRole('combobox', { name: 'Format' }).click()
  await page.getByRole('option', { name: 'Modern', exact: true }).click()
  await page.getByRole('button', { name: 'Create deck' }).click()
  await expect(page.getByRole('heading', { name: 'Burn' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Format' })).toHaveValue('Modern')

  await menu(page, 'Edit')
  await page.getByRole('textbox', { name: 'Name' }).fill('Mono-Red')
  await page.getByRole('radiogroup', { name: 'Status' }).getByText('Built').click()
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('link', { name: 'Back to your decks' }).click()
  await expect(page.getByRole('link', { name: 'Mono-Red 0 cards Modern Built' })).toBeVisible()
})

test('changes quantities and takes the last change back', async ({ page, db }) => {
  const id = addDeck(db, 'Burn', '4 Lightning Bolt\n2 Sol Ring\n\nSideboard\n1 Bloodbraid Elf')
  await page.goto(`/decks/${id}`)
  await expect(page.getByRole('heading', { name: 'Main deck 6' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Instants 4' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard 1' })).toBeVisible()
  await expect(inMain(page, 'The deck needs 54 more cards.')).toBeVisible()
  await expect(inMain(page, '“Sol Ring” is not legal in Modern.')).toBeVisible()

  await page.getByRole('button', { name: 'Lightning Bolt: one less' }).click()
  await expect(page.getByRole('heading', { name: 'Main deck 5' })).toBeVisible()
  await page.getByRole('button', { name: 'Lightning Bolt: 3, enter a quantity' }).click()
  await page.getByRole('textbox', { name: 'Lightning Bolt: quantity' }).fill('20')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Main deck 22' })).toBeVisible()
  await expect(page.getByText('Added 17× Lightning Bolt')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { name: 'Main deck 5' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden()

  await page.getByRole('button', { name: 'Remove Bloodbraid Elf' }).click()
  await expect(page.getByRole('heading', { name: 'Sideboard' })).toBeHidden()
  await page.keyboard.press('z')
  await expect(page.getByRole('heading', { name: 'Sideboard 1' })).toBeVisible()
})

test('gives a deck labels, a note and a cover', async ({ page, db }) => {
  addDeck(db, 'Zoo')
  updateDeck(db, addDeck(db, 'Elves'), { labels: ['Tournament'] })
  const id = addDeck(db, 'Burn', '4 Lightning Bolt\n1 Bloodbraid Elf')
  await page.goto(`/decks/${id}`)
  await menu(page, 'Edit')
  const dialog = page.getByRole('dialog', { name: 'Edit deck' })
  await expect(dialog.getByRole('radio', { name: 'Commander or most valuable card' })).toBeChecked()
  await dialog.getByRole('combobox', { name: 'Labels' }).click()
  await page.getByRole('option', { name: 'Tournament' }).click()
  await dialog.getByRole('combobox', { name: 'Labels' }).fill('Red')
  await page.keyboard.press('Enter')
  await dialog.getByRole('textbox', { name: 'Note' }).fill('Needs an answer to lifegain.')
  await dialog.getByRole('radio', { name: 'Bloodbraid Elf' }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  const { labels, note, cover } = getDeck(db, id)
  expect([labels, note, cover?.name]).toEqual([['Tournament', 'Red'], 'Needs an answer to lifegain.', 'Bloodbraid Elf'])
})

test('compares a deck with the collection only when asked', async ({ page, db }) => {
  const id = addDeck(db, 'Burn', '4 Lightning Bolt')
  await page.goto(`/decks/${id}`)
  await expect(page.getByRole('heading', { name: 'Main deck 4' })).toBeVisible()
  await expect(page.getByText(/missing/)).toBeHidden()

  await page.goto('/settings')
  await page.getByRole('switch', { name: 'Compare decks with your collection' }).press('Space')
  await page.goto('/decks')
  await expect(page.getByRole('link', { name: /4 missing for/ })).toBeVisible()
  await page.getByRole('link', { name: /Burn/ }).click()
  await expect(inMain(page, '4 missing')).toBeVisible()

  await compare(page)
  await expect(page.getByText(/missing/)).toBeHidden()
})

test('turns a pasted list into a deck and helps with unknown names', async ({ page }) => {
  await page.goto('/decks')
  await page.getByRole('textbox', { name: 'Name of the new deck' }).fill('Not this one')
  await page.getByRole('button', { name: 'Paste a list' }).click()
  await page.getByRole('textbox', { name: 'List' }).fill('About\nName Burn\n\nDeck\n4 Lightnig Bolt\n1 Sol Ring')
  await page.getByRole('dialog').getByRole('button', { name: 'Create deck' }).click()
  await expect(page.getByText('Added 1 card')).toBeVisible()
  await page.getByRole('button', { name: 'Did you mean “Lightning Bolt”?' }).click()
  await expect(page.getByRole('img', { name: 'In the deck' })).toBeVisible()
  await page.getByRole('button', { name: 'Open deck' }).click()
  await expect(page.getByRole('heading', { name: 'Burn' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Main deck 5' })).toBeVisible()
  await goTo(page, 'Decks')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
})

test('replaces a deck with a pasted list and takes it back', async ({ page, db }) => {
  const id = addDeck(db, 'Burn', '4 Lightning Bolt\nSideboard\n1 Sol Ring')
  await page.goto(`/decks/${id}`)
  await menu(page, 'Paste a list')
  await page.getByRole('textbox', { name: 'List' }).fill('2 Bloodbraid Elf')
  await page.getByRole('checkbox', { name: 'Replace the current cards' }).check()
  await page.getByRole('button', { name: 'Replace cards' }).click()
  await expect(page.getByRole('heading', { name: 'Main deck 2' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard' })).toBeHidden()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { name: 'Main deck 4' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard 1' })).toBeVisible()
})

test('finds fitting cards and adds them while the deck stays in reach', async ({ page, db, isMobile }) => {
  const id = addDeck(db, 'Burn', '1 Sol Ring')
  await page.goto(`/decks/${id}`)
  if (isMobile) await page.getByText('Search', { exact: true }).click()
  await search(page).fill('t:instant')
  await expect(inMain(page, '1 card')).toBeVisible()
  await page.getByRole('button', { name: 'Add Lightning Bolt' }).click()
  await page.getByRole('button', { name: 'Add Lightning Bolt' }).click()
  await expect(page.getByRole('button', { name: /2× ?Lightning Bolt/ })).toBeVisible()
  await page.getByRole('combobox', { name: 'Add cards' }).click()
  await page.getByRole('option', { name: 'To sideboard' }).click()
  await page.getByRole('button', { name: 'Add Lightning Bolt' }).click()
  await expect(page.getByRole('button', { name: /3× ?Lightning Bolt/ })).toBeVisible()

  await search(page).fill('sol ring')
  await expect(page.getByText('No cards match this search.')).toBeVisible()
  await page.getByRole('checkbox', { name: /Only fitting/ }).uncheck()
  await expect(page.getByRole('button', { name: /1× ?Sol Ring/ })).toBeVisible()
  await expect(page).toHaveURL(/q=sol\+ring/)

  if (isMobile) await page.goBack()
  await expect(page.getByRole('heading', { name: 'Main deck 3' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard 1' })).toBeVisible()
})

test('looks for a commander first', async ({ page, db }) => {
  db.exec(`UPDATE cards SET legalities = '{"commander":"legal"}'`)
  const id = addDeck(db, 'Lim-Dûl')
  updateDeck(db, id, { format: 'commander' })
  await page.goto(`/decks/${id}`)
  await page.getByRole('button', { name: 'Find a commander' }).click()
  await expect(page.getByRole('combobox', { name: 'Add cards' })).toHaveValue('As commander')
  await page.getByRole('button', { name: 'Add Lim-Dûl the Necromancer' }).click()
  await expect(page.getByRole('combobox', { name: 'Add cards' })).toHaveValue('To main deck')
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Commander 1' })).toBeVisible()
})

test('shows statistics and copies the missing cards for a shop', async ({ page, db, isMobile }) => {
  const id = addDeck(db, 'Burn', '4 Lightning Bolt\n2 Bloodbraid Elf\n1 Delver of Secrets')
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.goto(`/decks/${id}`)
  await compare(page)
  if (isMobile) await page.getByText('Statistics', { exact: true }).click()
  await expect(page.getByRole('heading', { name: /^7 missing for/ })).toBeVisible()
  await expect(page.getByText('Mana value 1: 5 cards')).toBeAttached()
  await expect(page.getByRole('row', { name: /^R 6/ })).toBeVisible()
  await expect(page.getByRole('row', { name: 'Creatures 3' })).toBeVisible()

  await page.getByRole('button', { name: 'Copy' }).click()
  await expect(page.getByText('Copied 7 cards as a shopping list')).toBeVisible()
  await menu(page, 'Paste a list')
  await page.getByRole('textbox', { name: 'List' }).press('Control+V')
  await expect(page.getByRole('textbox', { name: 'List' })).toHaveValue(
    '4 Lightning Bolt\n2 Bloodbraid Elf\n1 Delver of Secrets // Insectile Aberration\n',
  )
})

test('copies a deck as text, duplicates it and brings it back after deleting', async ({ page, db, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const id = addDeck(db, 'Burn', '3 Lightning Bolt (LEA)\n1 Lightning Bolt (CLU)\n\nSideboard\n2 Sol Ring')
  updateDeck(db, id, { built: true })
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
  await page.goto(`/decks/${id}`)
  await menu(page, 'Copy list')
  await expect.poll(clipboard).toMatch(/Sideboard\n2 Sol Ring \(/)
  await menu(page, 'Copy list with names only')
  await expect.poll(clipboard).toContain('Sideboard\n2 Sol Ring\n')

  await menu(page, 'Duplicate')
  await expect(page.getByRole('heading', { name: 'Burn (copy)' })).toBeVisible()
  await menu(page, 'Delete')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
  await page.getByRole('link', { name: /Burn/ }).click()
  await menu(page, 'Delete')
  await expect(page.getByText('Give your first deck a name')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('link', { name: /Burn 4 cards R Modern Built/ }).click()
  await expect(page.getByRole('button', { name: 'Lightning Bolt: 3, enter a quantity' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard 2' })).toBeVisible()
})

test('adds an open card to a deck, moves it and changes its printing', async ({ page, db }) => {
  const burn = addDeck(db, 'Burn', '4 Lightning Bolt (LEA)')
  const zoo = addDeck(db, 'Zoo')
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /Lightning Bolt/ }).click()
  await expect(panel(page).getByRole('heading', { name: 'In 1 deck' })).toBeVisible()
  await expect(panel(page).getByText('4× Main deck, idea')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Add to “Zoo”' }).click()
  await expect(panel(page).getByRole('heading', { name: 'In 2 decks' })).toBeVisible()
  await page.keyboard.press('d')
  await expect(panel(page).getByText('2× Main deck, idea')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Choose another deck' }).click()
  await page.getByRole('menuitem', { name: 'Burn' }).click()
  await expect(page.getByText('Added 1× Lightning Bolt to “Burn”')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(panel(page).getByText('4× Main deck, idea')).toBeVisible()

  await panel(page).getByRole('link', { name: 'Burn' }).click()
  await expect(page).toHaveURL(new RegExp(`/decks/${burn}$`))
  await page.getByRole('button', { name: 'Lightning Bolt', exact: true }).click()
  await expect(panel(page).getByRole('heading', { name: '4× in “Burn”' })).toBeVisible()
  await panel(page).getByRole('combobox', { name: 'Section for Lightning Bolt' }).click()
  await page.getByRole('option', { name: 'Sideboard' }).click()
  await expect(page.getByText('Moved 4× Lightning Bolt to Sideboard')).toBeVisible()
  await panel(page)
    .getByRole('button', { name: /Ravnica: Clue Edition/ })
    .click()
  await panel(page).getByRole('button', { name: 'Use this printing in the deck' }).click()
  await expect(panel(page).getByRole('button', { name: 'Use this printing in the deck' })).toBeHidden()
  await panel(page).getByRole('link', { name: 'Zoo' }).click()
  await expect(page).toHaveURL(new RegExp(`/decks/${zoo}$`))
})
