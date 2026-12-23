import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { makeCard } from '../bench/scan/card.ts'
import { buildApp } from '../server/app.ts'
import { createImporter } from '../server/import.ts'
import { loadPhoneSetup } from '../server/phone.ts'
import { createArtworkIndex } from '../server/scan/artworks.ts'
import { insertCards } from '../server/testing/cards.ts'
import { madeUpCard, madeUpPictures, photoOf } from './cardPictures.ts'
import { test as base, expect, goTo } from './fixtures.ts'

const CARD = 5

const test = base.extend({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  pictures: async ({}, use) => use(madeUpPictures),
})

test.use({
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream=deny'],
  },
})

async function choosePhoto(page: Page, seed: number | null) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Foto auswählen' }).click()
  const buffer = await photoOf(seed === null ? null : makeCard(seed), 3)
  await (await chooser).setFiles({ name: 'karte.jpg', mimeType: 'image/jpeg', buffer })
}

test('without a camera a photo can be scanned as foil and undone', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD), madeUpCard(8)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scannen')
  await expect(page.getByText('Der Browser darf die Kamera nicht benutzen')).toBeVisible()
  await page.getByRole('radiogroup', { name: 'Ausführung' }).getByText('Foil').click()
  await choosePhoto(page, CARD)

  const status = page.getByRole('status')
  await expect(status).toContainText('Halosul Halnor')
  await expect(status).toContainText('4,00 €')
  await expect(status).toContainText('1XK #197, Foil EN NM')
  await page.reload()
  await expect(status).toContainText('Halosul Halnor')

  await page.getByRole('button', { name: 'Liste leeren' }).click()
  await expect(status).toBeEmpty()
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(status).toContainText('Halosul Halnor')
  await expect(page.getByText('Liste geleert')).toBeHidden()

  await page.getByRole('button', { name: 'Halosul Halnor: eine mehr' }).click()
  await expect(page.getByRole('heading', { name: '2 Karten, 8,00 €' })).toBeVisible()
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(page.getByRole('heading', { name: '1 Karte, 4,00 €' })).toBeVisible()
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(status).toBeEmpty()
  await expect(page.getByRole('region', { name: 'Gescannte Karten' })).toBeHidden()
  await goTo(page, 'Sammlung')
  await expect(page.getByText('Leg eine Kollektion an')).toBeVisible()
})

test('asks when two cards look the same and adds nothing by itself', async ({ page, db }) => {
  insertCards(db, [
    madeUpCard(CARD, { name: 'Zwilling Eins' }),
    madeUpCard(CARD, { name: 'Zwilling Zwei', collector_number: '3', oracle_id: 'other' }),
  ])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scannen')
  const question = page.getByRole('region', { name: 'Unsicher erkannt' })

  await choosePhoto(page, CARD)
  await expect(question).toBeVisible()
  expect(db.prepare('SELECT count(*) AS entries FROM entries').get()).toEqual({ entries: 0 })
  await question.getByRole('button', { name: 'Keine davon' }).click()
  await expect(question).toBeHidden()

  await choosePhoto(page, CARD)
  await question.getByRole('button', { name: 'Zwilling Zwei' }).click()
  await expect(page.getByRole('status')).toContainText('Zwilling Zwei')
  await expect(question).toBeHidden()
  expect(db.prepare('SELECT quantity FROM entries').all()).toEqual([{ quantity: 1 }])
})

test('corrects a guessed printing with one tap', async ({ page, db }) => {
  insertCards(db, [
    madeUpCard(CARD),
    madeUpCard(CARD, { set: 'abc', set_name: 'Later Reprint', collector_number: '12', released_at: '2024-01-01' }),
  ])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.route('**/api/scan/ocr/**', (route) => route.abort())
  await page.goto('/scannen')
  const status = page.getByRole('status')
  const latest = page.getByRole('list', { name: 'Drucke von Halosul Halnor' }).first()
  const owned = () =>
    db.prepare('SELECT set_code, quantity FROM entries JOIN cards ON cards.id = card_id ORDER BY set_code').all()

  await choosePhoto(page, CARD)
  await expect(status).toContainText('Druck geraten: ABC #12')
  await expect(latest.getByRole('button', { name: 'ABC #12' })).toHaveAttribute('aria-pressed', 'true')
  await latest.getByRole('button', { name: '1XK #197' }).click()
  await expect(status).toContainText('1XK #197')
  await expect(status).not.toContainText('geraten')
  await expect(latest).toBeHidden()
  expect(owned()).toEqual([{ set_code: '1xk', quantity: 1 }])

  await choosePhoto(page, CARD)
  await expect(status).toContainText('2× Halosul Halnor')
  await expect(status).toContainText('Druck geraten: 1XK #197')
  await page.getByRole('button', { name: 'Druck geraten: Halosul Halnor prüfen' }).click()
  const inList = page.getByRole('region', { name: 'Gescannte Karten' }).getByRole('list', { name: /^Drucke/ })
  await inList.getByRole('button', { name: 'ABC #12' }).click()
  await expect(status).toContainText('2× Halosul Halnor')
  await expect(status).toContainText('ABC #12')
  expect(owned()).toEqual([{ set_code: 'abc', quantity: 2 }])

  await page.getByRole('button', { name: 'Anderer Druck' }).click()
  await latest.getByRole('button', { name: '1XK #197' }).click()
  await expect(page.getByRole('heading', { name: '2 Karten, 3,00 €' })).toBeVisible()
  await expect(status).toContainText('1XK #197')
  expect(owned()).toEqual([
    { set_code: '1xk', quantity: 1 },
    { set_code: 'abc', quantity: 1 },
  ])
})

test('says when there is no card on the photo', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scannen')
  await choosePhoto(page, null)
  await expect(page.getByText('Auf dem Foto ist keine Karte zu erkennen.')).toBeVisible()
})

test('points to the phone mode when the connection is not secure', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }))
  await page.goto('/scannen')
  await expect(page.getByText('npm run phone')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Foto auswählen' })).toBeVisible()
})

test.describe('in phone mode', () => {
  test.use({ ignoreHTTPSErrors: true })

  test('reads the small print although every request needs the access key', async ({ page, db }) => {
    insertCards(db, [
      madeUpCard(CARD),
      madeUpCard(CARD, { set: 'abc', collector_number: '12', released_at: '2024-01-01' }),
    ])
    await createArtworkIndex(db, madeUpPictures).run()
    const directory = mkdtempSync(join(tmpdir(), 'deck-tracker-phone-'))
    const { https, accessKey } = await loadPhoneSetup(directory, ['127.0.0.1'])
    const app = buildApp({ db, webRoot: join(import.meta.dirname, '..', 'dist'), https, accessKey })
    try {
      const address = await app.listen({ port: 0, host: '127.0.0.1' })
      expect((await page.request.get(`${address}/api/scan/ocr/worker.min.js`)).status()).toBe(401)
      await page.goto(`${address}/?key=${accessKey}`)
      await goTo(page, 'Scannen')
      await choosePhoto(page, CARD)
      await expect(page.getByRole('status')).toContainText('1XK #197')
      await expect(page.getByRole('status')).not.toContainText('geraten')
    } finally {
      await app.close()
      rmSync(directory, { recursive: true })
    }
  })
})

test.describe('with card data from before the scanner existed', () => {
  test.use({
    importer: async ({ db }, use) => {
      const bulk = {
        updated_at: '2026-12-23T10:00:00Z',
        jsonl_download_uri: 'https://data.scryfall.io/cards.jsonl',
        compressed_size: 1000,
      }
      const answers = [bulk, madeUpCard(CARD, { id: 'card' })]
      await use(createImporter(db, async () => Response.json(answers.shift())))
    },
  })

  test('updates it first', async ({ page, db }) => {
    db.exec('DELETE FROM cards')
    insertCards(db, [madeUpCard(CARD, { id: 'card' })])
    db.exec('UPDATE cards SET illustration_id = NULL, look = NULL, image_thumb = NULL')
    await page.goto('/scannen')
    await page.getByRole('button', { name: 'Kartendaten laden' }).click()
    await page.getByRole('button', { name: 'Kartenbilder einlesen' }).click()
    await expect(page.getByRole('region', { name: 'Kamera' })).toBeVisible()
  })
})
