import { expect, goTo, inMain, panel, search, test } from './fixtures.ts'

test('collects cards from the search to the collection page', async ({ page }) => {
  await page.goto('/karten?q=bolt')
  await page.getByRole('button', { name: /Lightning Bolt/ }).click()
  await panel(page).getByRole('button', { name: 'Zur Sammlung hinzufügen' }).click()
  await expect(panel(page).getByText('1× in deiner Sammlung')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Lightning Bolt: eine mehr' }).click()
  await expect(panel(page).getByText('2× in deiner Sammlung')).toBeVisible()

  await panel(page).getByRole('button', { name: 'Ausführung, Sprache und Zustand wählen' }).click()
  await page.getByRole('combobox', { name: 'Ausführung' }).click()
  await page.getByRole('option', { name: 'Foil' }).click()
  await page.keyboard.press('Escape')
  await panel(page).getByRole('button', { name: 'Zu „Meine Sammlung“ hinzufügen' }).click()
  await expect(panel(page).getByText('3× in deiner Sammlung')).toBeVisible()

  await panel(page).getByRole('button', { name: 'Schließen' }).click()
  await goTo(page, 'Sammlung')
  await page.getByRole('link', { name: /Meine Sammlung/ }).click()
  await expect(inMain(page, '3 Karten, 3,18 €')).toBeVisible()
  await page.getByRole('button', { name: 'Lightning Bolt: eine weniger' }).click()
  await expect(inMain(page, '2 Karten, 2,29 €')).toBeVisible()
  await page.getByRole('button', { name: 'Lightning Bolt: 1, Anzahl eingeben' }).first().click()
  await page.getByRole('textbox', { name: 'Lightning Bolt: Anzahl' }).fill('8')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main').getByText(/^9 Karten/)).toBeVisible()
})

test('creates, renames and deletes a collection', async ({ page }) => {
  await page.goto('/sammlung')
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
  await expect(page.getByText('Leg eine Kollektion an')).toBeVisible()
})

test('imports and exports a CSV file', async ({ page }) => {
  await page.goto('/sammlung')
  await page.getByRole('textbox', { name: 'Name der neuen Kollektion' }).fill('Ordner')
  await page.getByRole('button', { name: 'Kollektion anlegen' }).click()
  await page.getByRole('button', { name: 'Kollektion bearbeiten' }).click()
  await page.getByRole('menuitem', { name: 'CSV importieren' }).click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'karten.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Quantity,Name\n4,Sol Ring\n1,Sol Rign'),
  })
  await expect(page.getByText('4 Karten importiert')).toBeVisible()
  await expect(page.getByText('Zeile 3')).toBeVisible()
  await page.getByRole('button', { name: 'Fertig' }).click()
  await expect(inMain(page, '4 Karten, 4,40 €')).toBeVisible()
  await page.getByRole('button', { name: 'Kollektion bearbeiten' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Als CSV exportieren' }).click()
  expect((await download).suggestedFilename()).toContain('.csv')
})

test('tags a card and finds it by its tag', async ({ page }) => {
  await page.goto('/karten?q=bolt')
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
