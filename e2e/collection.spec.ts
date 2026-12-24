import type { Page } from '@playwright/test'
import { addEntry } from '../server/collections.ts'
import { importList } from '../server/listImport.ts'
import { newEntrySchema } from '../shared/collections.ts'
import { expect, goTo, inMain, panel, search, test } from './fixtures.ts'

test('collects cards from the search to the collection page', async ({ page }) => {
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /Lightning Bolt/ }).click()
  await panel(page).getByRole('button', { name: 'Zur Sammlung hinzufügen' }).click()
  await expect(panel(page).getByText('1× in deiner Sammlung')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Lightning Bolt: eine mehr' }).click()
  await expect(panel(page).getByText('2× in deiner Sammlung')).toBeVisible()

  await panel(page).getByRole('button', { name: 'Ausführung, Sprache und Zustand wählen' }).click()
  await page.getByRole('combobox', { name: 'Ausführung' }).click()
  await page.getByRole('option', { name: 'Foil' }).click()
  await page.keyboard.press('Escape')
  await panel(page).getByRole('button', { name: 'Zur Sammlung hinzufügen' }).click()
  await expect(panel(page).getByText('3× in deiner Sammlung')).toBeVisible()

  await panel(page).getByRole('button', { name: 'Schließen' }).click()
  await goTo(page, 'Sammlung')
  await expect(page.getByRole('link', { name: /Alle Karten/ })).toContainText('3 Karten')
  await page.getByRole('link', { name: /Ohne Kollektion/ }).click()
  await expect(inMain(page, '3 Karten, 3,18 €')).toBeVisible()
  await page.getByRole('button', { name: 'Lightning Bolt: eine weniger' }).click()
  await expect(inMain(page, '2 Karten, 2,29 €')).toBeVisible()
  await page.getByRole('button', { name: 'Lightning Bolt: 1, Anzahl eingeben' }).first().click()
  await page.getByRole('textbox', { name: 'Lightning Bolt: Anzahl' }).fill('8')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main').getByText(/^9 Karten/)).toBeVisible()
})

test('adds all unsorted cards to a new collection and takes that back', async ({ page, db }) => {
  const card = db.prepare("SELECT id AS cardId FROM cards WHERE name = 'Sol Ring'").get()
  addEntry(db, newEntrySchema.parse({ ...card, quantity: 3 }))
  await page.goto('/collections')
  await page.getByRole('link', { name: /Ohne Kollektion/ }).click()
  await page.getByRole('button', { name: 'Alle zu Kollektion hinzufügen' }).click()
  const dialog = page.getByRole('dialog', { name: '3 Karten hinzufügen' })
  await dialog.getByRole('textbox', { name: 'Name der neuen Kollektion' }).fill('Ordner')
  await dialog.getByRole('button', { name: 'Anlegen und hinzufügen' }).click()
  await expect(page.getByText('3 Karten zu „Ordner“ hinzugefügt')).toBeVisible()
  await expect(page.getByText('Hier ist nichts mehr zu sortieren.')).toBeVisible()

  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(page.getByRole('button', { name: 'Alle zu Kollektion hinzufügen' })).toBeVisible()
  await page.getByRole('button', { name: 'Alle zu Kollektion hinzufügen' }).click()
  await dialog.getByRole('button', { name: /Ordner/ }).click()
  await goTo(page, 'Sammlung')
  await expect(page.getByRole('link', { name: /Ordner/ })).toContainText('3 Karten')
  await expect(page.getByRole('link', { name: /Ohne Kollektion/ })).toBeHidden()
})

test('creates, renames and deletes a collection', async ({ page }) => {
  await page.goto('/collections')
  await page.getByRole('textbox', { name: 'Name der neuen Kollektion' }).fill('Ordner')
  await page.getByRole('button', { name: 'Kollektion anlegen' }).click()
  await expect(page.getByRole('heading', { name: 'Ordner' })).toBeVisible()
  await page.getByRole('button', { name: 'Kollektion bearbeiten' }).click()
  await page.getByRole('menuitem', { name: 'Umbenennen' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Roter Ordner')
  await page.getByRole('button', { name: 'Umbenennen' }).click()
  await expect(page.getByRole('heading', { name: 'Roter Ordner' })).toBeVisible()
  await page.getByRole('button', { name: 'Kollektion bearbeiten' }).click()
  await page.getByRole('menuitem', { name: 'Löschen' }).click()
  await page.getByRole('button', { name: 'Kollektion löschen' }).click()
  await expect(page.getByText('leg eine Kollektion an')).toBeVisible()
})

const MANABOX = `Binder Name,Binder Type,Name,Set code,Set name,Collector number,Foil,Quantity,ManaBox ID,Condition,Language
Hobbit,binder,Sol Ring,BLC,Bloomburrow Commander,,normal,4,1,near_mint,de
Hobbit,binder,Sol Rign,XXX,,,normal,1,2,near_mint,de
Rares,binder,Lightning Bolt,CLU,Ravnica: Clue Edition,,foil,2,3,near_mint,en
Wunschliste,list,Bloodbraid Elf,ARB,Alara Reborn,,normal,3,4,near_mint,en`

const manaBoxFile = { name: 'ManaBox_Collection.csv', mimeType: 'text/csv', buffer: Buffer.from(MANABOX) }

const importDialog = (page: Page) => page.getByRole('dialog', { name: 'Karten importieren' })

const chooseManaBoxFile = async (page: Page) => {
  await page.goto('/collections')
  await page.getByRole('button', { name: 'Karten importieren' }).click()
  await importDialog(page).locator('input[type=file]').setInputFiles(manaBoxFile)
  await expect(importDialog(page).getByText('9 Karten aus ManaBox')).toBeVisible()
}

test('imports the binders of ManaBox as collections and takes them back', async ({ page }) => {
  await chooseManaBoxFile(page)
  const dialog = importDialog(page)
  await expect(dialog.getByRole('checkbox', { name: /Hobbit/ })).toBeChecked()
  await expect(dialog.getByRole('checkbox', { name: /Wunschliste/ })).not.toBeChecked()
  await expect(dialog.getByText('Eine Zeile fehlt')).toBeVisible()
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Sol Rign' })).toContainText('Unbekannte Karte.')
  await dialog.getByRole('button', { name: '6 Karten importieren' }).click()
  await expect(page.getByText('6 Karten importiert')).toBeVisible()
  await expect(page.getByRole('link', { name: /Hobbit/ })).toContainText('4 Karten')
  await expect(page.getByRole('link', { name: /Rares/ })).toContainText('2 Karten')

  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(page.getByText('Hier siehst du, was du besitzt.')).toBeVisible()
  await expect(page.getByRole('link', { name: /Hobbit/ })).toBeHidden()
})

test('counts nothing twice when the same file is imported again', async ({ page, db }) => {
  importList(db, { text: MANABOX, to: null, folders: null, onlyMissing: true })
  await chooseManaBoxFile(page)
  const dialog = importDialog(page)
  await expect(dialog.getByRole('button', { name: 'Alle Karten sind schon da' })).toBeDisabled()
  await dialog.getByRole('checkbox', { name: /Wunschliste/ }).check()
  await expect(dialog.getByRole('button', { name: '3 Karten importieren' })).toBeEnabled()
  await dialog.getByRole('checkbox', { name: /Vorhandene Karten/ }).uncheck()
  await expect(dialog.getByRole('button', { name: '9 Karten importieren' })).toBeEnabled()
})

test('imports a pasted list into a new collection', async ({ page }) => {
  await page.goto('/collections')
  await page.getByRole('button', { name: 'Karten importieren' }).click()
  const dialog = importDialog(page)
  await dialog.getByRole('textbox', { name: 'Oder eine Liste einfügen' }).fill('Hallo')
  await dialog.getByRole('button', { name: 'Liste prüfen' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Darin steht keine bekannte Karte.')
  await dialog.getByRole('button', { name: 'Zurück' }).click()
  await dialog.getByRole('textbox', { name: 'Oder eine Liste einfügen' }).fill('2 Sol Ring\n1 Lightning Bolt *F*')
  await dialog.getByRole('button', { name: 'Liste prüfen' }).click()
  await dialog.getByRole('combobox', { name: 'Wohin damit?' }).click()
  await page.getByRole('option', { name: 'Neue Kollektion …' }).click()
  await expect(dialog.getByRole('button', { name: '3 Karten importieren' })).toBeDisabled()
  await dialog.getByRole('textbox', { name: 'Name der neuen Kollektion' }).fill('Box')
  await dialog.getByRole('button', { name: '3 Karten importieren' }).click()
  await expect(page.getByRole('link', { name: /Box/ })).toContainText('3 Karten')
})

test('imports into an open collection and exports it', async ({ page }) => {
  await page.goto('/collections')
  await page.getByRole('textbox', { name: 'Name der neuen Kollektion' }).fill('Ordner')
  await page.getByRole('button', { name: 'Kollektion anlegen' }).click()
  await page.getByRole('button', { name: 'Kollektion bearbeiten' }).click()
  await page.getByRole('menuitem', { name: 'Karten importieren' }).click()
  const dialog = page.getByRole('dialog', { name: 'In „Ordner“ importieren' })
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'karten.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from([0x50, 0x4b, 3, 4, 20, 0]),
  })
  await expect(dialog.getByRole('alert')).toContainText('Das ist keine Textdatei.')
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'karten.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Quantity,Name\n4,Sol Ring'),
  })
  await dialog.getByRole('button', { name: '4 Karten importieren' }).click()
  await expect(inMain(page, '4 Karten, 4,40 €')).toBeVisible()
  await page.getByRole('button', { name: 'Kollektion bearbeiten' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Als CSV exportieren' }).click()
  expect((await download).suggestedFilename()).toContain('.csv')
})

test('tags a card and finds it by its tag', async ({ page }) => {
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /Lightning Bolt/ }).click()
  await panel(page).getByRole('combobox', { name: 'Tags' }).fill('Trade')
  await page.keyboard.press('Enter')
  await expect(panel(page).getByText('Trade', { exact: true })).toBeVisible()
  await panel(page).getByRole('button', { name: 'Schließen' }).click()
  await search(page).fill('tag:trade')
  await expect(inMain(page, '1 Karte')).toBeVisible()
})

test('fills a set and shows what is missing', async ({ page }) => {
  await page.goto('/sets')
  await page.getByRole('textbox', { name: 'Set suchen' }).fill('innistrad')
  await page.getByRole('link', { name: /Innistrad/ }).click()
  await expect(inMain(page, '0 von 1')).toBeVisible()
  await page.getByRole('button', { name: /Delver of Secrets.* hinzufügen/ }).click()
  await expect(inMain(page, '1 von 1')).toBeVisible()
  await page.getByText('Fehlt mir').click()
  await expect(page.getByText('Hier fehlt dir keine Karte mehr.')).toBeVisible()
  await goTo(page, 'Sets')
  await expect(page.getByRole('main').getByRole('link', { name: / von / })).toHaveCount(1)
})
