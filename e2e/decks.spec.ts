import type { DatabaseSync } from 'node:sqlite'
import { createDeckFromText } from '../server/deckImport.ts'
import { updateDeck } from '../server/decks.ts'
import { newDeckSchema } from '../shared/decks.ts'
import { expect, goTo, inMain, search, test } from './fixtures.ts'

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

test('finds fitting cards and adds them while the deck stays in reach', async ({ page, db, isMobile }) => {
  const id = addDeck(db, 'Burn', '1 Sol Ring')
  await page.goto(`/decks/${id}`)
  if (isMobile) await page.getByText('Suche', { exact: true }).click()
  await search(page).fill('t:instant')
  await expect(inMain(page, '1 Karte')).toBeVisible()
  await page.getByRole('button', { name: 'Lightning Bolt hinzufügen' }).click()
  await page.getByRole('button', { name: 'Lightning Bolt hinzufügen' }).click()
  await expect(page.getByRole('button', { name: /2× ?Lightning Bolt/ })).toBeVisible()
  await page.getByRole('combobox', { name: 'Karten hinzufügen' }).click()
  await page.getByRole('option', { name: 'Ins Sideboard' }).click()
  await page.getByRole('button', { name: 'Lightning Bolt hinzufügen' }).click()
  await expect(page.getByRole('button', { name: /3× ?Lightning Bolt/ })).toBeVisible()

  await search(page).fill('sol ring')
  await expect(page.getByText('Keine Karte passt zu dieser Suche.')).toBeVisible()
  await page.getByRole('checkbox', { name: /Nur passende/ }).uncheck()
  await expect(page.getByRole('button', { name: /1× ?Sol Ring/ })).toBeVisible()
  await expect(page).toHaveURL(/q=sol\+ring/)

  if (isMobile) await page.goBack()
  await expect(page.getByRole('heading', { name: 'Hauptdeck 3' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard 1' })).toBeVisible()
})

test('looks for a commander first', async ({ page, db }) => {
  db.exec(`UPDATE cards SET legalities = '{"commander":"legal"}'`)
  const id = addDeck(db, 'Lim-Dûl')
  updateDeck(db, id, { format: 'commander' })
  await page.goto(`/decks/${id}`)
  await page.getByRole('button', { name: 'Commander suchen' }).click()
  await expect(page.getByRole('combobox', { name: 'Karten hinzufügen' })).toHaveValue('Als Commander')
  await page.getByRole('button', { name: 'Lim-Dûl the Necromancer hinzufügen' }).click()
  await expect(page.getByRole('combobox', { name: 'Karten hinzufügen' })).toHaveValue('Ins Hauptdeck')
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Commander 1' })).toBeVisible()
})

test('shows statistics and copies the missing cards for a shop', async ({ page, db, isMobile }) => {
  const id = addDeck(db, 'Burn', '4 Lightning Bolt\n2 Bloodbraid Elf\n1 Delver of Secrets')
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.goto(`/decks/${id}`)
  if (isMobile) await page.getByText('Statistik', { exact: true }).click()
  await expect(page.getByRole('heading', { name: /^7 fehlen für/ })).toBeVisible()
  await expect(page.getByText('Manawert 1: 5 Karten')).toBeAttached()
  await expect(page.getByRole('row', { name: /^R 6/ })).toBeVisible()
  await expect(page.getByRole('row', { name: 'Kreaturen 3' })).toBeVisible()

  await page.getByRole('button', { name: 'Kopieren' }).click()
  await expect(page.getByText('7 Karten als Einkaufsliste kopiert')).toBeVisible()
  await page.getByRole('button', { name: 'Deck bearbeiten' }).click()
  await page.getByRole('menuitem', { name: 'Liste einfügen' }).click()
  await page.getByRole('textbox', { name: 'Liste' }).press('Control+V')
  await expect(page.getByRole('textbox', { name: 'Liste' })).toHaveValue(
    '4 Lightning Bolt\n2 Bloodbraid Elf\n1 Delver of Secrets // Insectile Aberration\n',
  )
})

test('copies a deck as text, duplicates it and brings it back after deleting', async ({ page, db, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const id = addDeck(db, 'Burn', '3 Lightning Bolt (LEA)\n1 Lightning Bolt (CLU)\n\nSideboard\n2 Sol Ring')
  updateDeck(db, id, { built: true })
  const choose = async (item: string) => {
    await page.getByRole('button', { name: 'Deck bearbeiten' }).click()
    await page.getByRole('menuitem', { name: item, exact: true }).click()
  }
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
  await page.goto(`/decks/${id}`)
  await choose('Liste kopieren')
  await expect.poll(clipboard).toMatch(/Sideboard\n2 Sol Ring \(/)
  await choose('Liste nur mit Namen kopieren')
  await expect.poll(clipboard).toContain('Sideboard\n2 Sol Ring\n')

  await choose('Deck duplizieren')
  await expect(page.getByRole('heading', { name: 'Burn (Kopie)' })).toBeVisible()
  await choose('Löschen')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
  await page.getByRole('link', { name: /Burn/ }).click()
  await choose('Löschen')
  await expect(page.getByText('Gib deinem ersten Deck einen')).toBeVisible()
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await page.getByRole('link', { name: /Burn 4 Karten R Modern Gebaut/ }).click()
  await expect(page.getByRole('button', { name: 'Lightning Bolt: 3, Anzahl eingeben' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sideboard 2' })).toBeVisible()
})
