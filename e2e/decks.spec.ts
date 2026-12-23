import type { DatabaseSync } from 'node:sqlite'
import { createDeckFromText } from '../server/deckImport.ts'
import { newDeckSchema } from '../shared/decks.ts'
import { expect, goTo, inMain, test } from './fixtures.ts'

const addDeck = (db: DatabaseSync, name: string, text = '') =>
  createDeckFromText(db, newDeckSchema.parse({ name, format: 'modern', text })).id

test('creates a deck and finds it in the overview', async ({ page }) => {
  await page.goto('/karten')
  await goTo(page, 'Decks')
  await page.getByRole('textbox', { name: 'Name des neuen Decks' }).fill('Burn')
  await page.getByRole('combobox', { name: 'Format' }).click()
  await page.getByRole('option', { name: 'Modern', exact: true }).click()
  await page.getByRole('button', { name: 'Deck anlegen' }).click()
  await expect(page.getByRole('heading', { name: 'Burn' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Format' })).toHaveValue('Modern')

  await page.getByRole('button', { name: 'Deck bearbeiten' }).click()
  await page.getByRole('menuitem', { name: 'Umbenennen' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Mono-Rot')
  await page.getByRole('button', { name: 'Umbenennen' }).click()
  await page.getByRole('switch', { name: 'Gebaut' }).click()
  await page.getByRole('link', { name: 'Zu allen Decks' }).click()
  await expect(page.getByRole('link', { name: 'Mono-Rot 0 Karten Modern Gebaut' })).toBeVisible()
})

test('changes quantities and takes the last change back', async ({ page, db }) => {
  const id = addDeck(db, 'Burn', '4 Lightning Bolt\n2 Sol Ring\n\nSideboard\n1 Bloodbraid Elf')
  await page.goto(`/decks/${id}`)
  await expect(page.getByRole('heading', { name: 'Hauptdeck 6' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Spontanzauber 4' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard 1' })).toBeVisible()
  await expect(inMain(page, 'Das Deck braucht noch 54 Karten.')).toBeVisible()
  await expect(inMain(page, '„Sol Ring“ ist in Modern nicht erlaubt.')).toBeVisible()
  await expect(inMain(page, '4 fehlen')).toBeVisible()

  await page.getByRole('button', { name: 'Lightning Bolt: eine weniger' }).click()
  await expect(page.getByRole('heading', { name: 'Hauptdeck 5' })).toBeVisible()
  await page.getByRole('button', { name: 'Lightning Bolt: 3, Anzahl eingeben' }).click()
  await page.getByRole('textbox', { name: 'Lightning Bolt: Anzahl' }).fill('20')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Hauptdeck 22' })).toBeVisible()
  await expect(page.getByText('17× Lightning Bolt hinzugefügt')).toBeVisible()
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(page.getByRole('heading', { name: 'Hauptdeck 5' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeHidden()

  await page.getByRole('button', { name: 'Bloodbraid Elf entfernen' }).click()
  await expect(page.getByRole('heading', { name: 'Sideboard' })).toBeHidden()
  await page.keyboard.press('z')
  await expect(page.getByRole('heading', { name: 'Sideboard 1' })).toBeVisible()
})

test('turns a pasted list into a deck and helps with unknown names', async ({ page }) => {
  await page.goto('/decks')
  await page.getByRole('textbox', { name: 'Name des neuen Decks' }).fill('Nicht dieses')
  await page.getByRole('button', { name: 'Liste einfügen' }).click()
  await page.getByRole('textbox', { name: 'Liste' }).fill('About\nName Burn\n\nDeck\n4 Lightnig Bolt\n1 Sol Ring')
  await page.getByRole('dialog').getByRole('button', { name: 'Deck anlegen' }).click()
  await expect(page.getByText('1 Karte hinzugefügt')).toBeVisible()
  await page.getByRole('button', { name: 'Meintest du „Lightning Bolt“?' }).click()
  await expect(page.getByRole('img', { name: 'Im Deck' })).toBeVisible()
  await page.getByRole('button', { name: 'Zum Deck' }).click()
  await expect(page.getByRole('heading', { name: 'Burn' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Hauptdeck 5' })).toBeVisible()
  await goTo(page, 'Decks')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
})

test('replaces a deck with a pasted list and takes it back', async ({ page, db }) => {
  const id = addDeck(db, 'Burn', '4 Lightning Bolt\nSideboard\n1 Sol Ring')
  await page.goto(`/decks/${id}`)
  await page.getByRole('button', { name: 'Deck bearbeiten' }).click()
  await page.getByRole('menuitem', { name: 'Liste einfügen' }).click()
  await page.getByRole('textbox', { name: 'Liste' }).fill('2 Bloodbraid Elf')
  await page.getByRole('checkbox', { name: 'Bisherige Karten ersetzen' }).check()
  await page.getByRole('button', { name: 'Karten ersetzen' }).click()
  await expect(page.getByRole('heading', { name: 'Hauptdeck 2' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard' })).toBeHidden()
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(page.getByRole('heading', { name: 'Hauptdeck 4' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard 1' })).toBeVisible()
})
