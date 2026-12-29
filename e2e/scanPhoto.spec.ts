import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { makeCard } from '../bench/scan/card.ts'
import { buildApp } from '../server/app.ts'
import { createCollection } from '../server/collections.ts'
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

/** Null is a photo without a card. */
async function choosePhotos(page: Page, ...seeds: (number | null | 'broken')[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose photos' }).click()
  const photos = seeds.map(async (seed) => ({
    name: `${seed}.jpg`,
    mimeType: 'image/jpeg',
    buffer: seed === 'broken' ? Buffer.from('no picture') : await photoOf(seed === null ? null : makeCard(seed), 3),
  }))
  await (await chooser).setFiles(await Promise.all(photos))
}

test('without a camera a photo can be scanned as foil and undone', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD), madeUpCard(8)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  await expect(page.getByText('The browser is not allowed to use the camera')).toBeVisible()
  await page.getByRole('radiogroup', { name: 'Finish' }).getByText('Foil').click()
  await choosePhotos(page, CARD)

  const status = page.getByRole('status')
  await expect(status).toContainText('Halosul Halnor')
  await expect(status).toContainText('€4.00')
  await expect(status).toContainText('1XK #197, Foil EN NM')
  await page.reload()
  await expect(status).toContainText('Halosul Halnor')

  await page.getByRole('button', { name: 'Clear list' }).click()
  await expect(status).toBeEmpty()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(status).toContainText('Halosul Halnor')
  await expect(page.getByText('Cleared the list')).toBeHidden()

  await page.getByRole('button', { name: 'Halosul Halnor: one more' }).click()
  await expect(page.getByRole('heading', { name: '2 cards, €8.00' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { name: '1 card, €4.00' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(status).toBeEmpty()
  await expect(page.getByRole('region', { name: 'Scanned cards' })).toBeHidden()
  await goTo(page, 'Collections')
  await expect(page.getByRole('heading', { name: 'Your first collection' })).toBeVisible()
})

test('adds a pile with one tap to the collection where the scan was started', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD), madeUpCard(8)])
  await createArtworkIndex(db, madeUpPictures).run()
  const box = createCollection(db, 'Red binder')
  createCollection(db, 'Trade cards')
  const places = () =>
    db
      .prepare('SELECT collections.name, quantity FROM entries JOIN collections ON collections.id = collection_id')
      .all()
  await page.goto(`/collections/${box.id}`)
  await page.getByRole('link', { name: 'Scan cards' }).click()
  await choosePhotos(page, CARD)
  const list = page.getByRole('region', { name: 'Scanned cards' })
  await expect(list.getByRole('heading', { name: /^1 card/ })).toBeVisible()
  expect(places()).toEqual([{ name: 'Unsorted', quantity: 1 }])
  await list.getByRole('button', { name: 'Add to “Red binder”' }).click()
  await expect(page.getByText('Added 1 card to “Red binder”')).toBeVisible()
  await expect(list).toBeHidden()
  expect(places()).toEqual([{ name: 'Red binder', quantity: 1 }])

  await page.getByRole('button', { name: 'Undo' }).click()
  await list.getByRole('button', { name: 'Choose another collection' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add 1 card' })
  await expect(dialog.getByRole('button', { name: /Red binder/ })).toBeHidden()
  await dialog.getByRole('button', { name: /Trade cards/ }).click()
  await expect(page.getByText('Added 1 card to “Trade cards”')).toBeVisible()
  expect(places()).toEqual([{ name: 'Trade cards', quantity: 1 }])
})

test('asks when two cards look the same and adds nothing by itself', async ({ page, db }) => {
  insertCards(db, [
    madeUpCard(CARD, { name: 'Twin One' }),
    madeUpCard(CARD, { name: 'Twin Two', collector_number: '3', oracle_id: 'other' }),
  ])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  const question = page.getByRole('region', { name: 'Unsure about a card' })

  await choosePhotos(page, CARD)
  await expect(question).toBeVisible()
  expect(db.prepare('SELECT count(*) AS entries FROM entries').get()).toEqual({ entries: 0 })
  await question.getByRole('button', { name: 'None of these' }).click()
  await expect(question).toBeHidden()

  await choosePhotos(page, CARD)
  await question.getByRole('button', { name: 'Twin Two' }).click()
  await expect(page.getByRole('status')).toContainText('Twin Two')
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
  await page.goto('/scan')
  const status = page.getByRole('status')
  const latest = page.getByRole('list', { name: 'Printings of Halosul Halnor' }).first()
  const owned = () =>
    db.prepare('SELECT set_code, quantity FROM entries JOIN cards ON cards.id = card_id ORDER BY set_code').all()

  await choosePhotos(page, CARD)
  await expect(status).toContainText('Printing guessed: ABC #12')
  await expect(latest.getByRole('button', { name: 'ABC #12' })).toHaveAttribute('aria-pressed', 'true')
  await latest.getByRole('button', { name: '1XK #197' }).click()
  await expect(status).toContainText('1XK #197')
  await expect(status).not.toContainText('guessed')
  await expect(latest).toBeHidden()
  expect(owned()).toEqual([{ set_code: '1xk', quantity: 1 }])

  await choosePhotos(page, CARD)
  await expect(status).toContainText('2× Halosul Halnor')
  await expect(status).toContainText('Printing guessed: 1XK #197')
  await page.getByRole('button', { name: 'Printing guessed: check Halosul Halnor' }).click()
  const inList = page.getByRole('region', { name: 'Scanned cards' }).getByRole('list', { name: /^Printings/ })
  await inList.getByRole('button', { name: 'ABC #12' }).click()
  await expect(status).toContainText('2× Halosul Halnor')
  await expect(status).toContainText('ABC #12')
  expect(owned()).toEqual([{ set_code: 'abc', quantity: 2 }])

  await page.getByRole('button', { name: 'Other printing' }).click()
  await latest.getByRole('button', { name: '1XK #197' }).click()
  await expect(page.getByRole('heading', { name: '2 cards, €3.00' })).toBeVisible()
  await expect(status).toContainText('1XK #197')
  expect(owned()).toEqual([
    { set_code: '1xk', quantity: 1 },
    { set_code: 'abc', quantity: 1 },
  ])
})

test('reads several photos and says how many had no card', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD), madeUpCard(8)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  await choosePhotos(page, CARD, 'broken', null, 8, null)
  await expect(page.getByText('No card found in 2 photos.')).toBeVisible()
  await expect(page.getByText('One file could not be opened as a photo.')).toBeVisible()
  await expect(page.getByRole('heading', { name: /^2 cards, / })).toBeVisible()
})

test('says when there is no card on the photo', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  await choosePhotos(page, null)
  await expect(page.getByText('No card found in the photo.')).toBeVisible()
})

test('points to the phone mode when the connection is not secure', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }))
  await page.goto('/scan')
  await expect(page.getByText('npm run phone')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Choose photos' })).toBeVisible()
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
      await goTo(page, 'Scan')
      await choosePhotos(page, CARD)
      await expect(page.getByRole('status')).toContainText('1XK #197')
      await expect(page.getByRole('status')).not.toContainText('guessed')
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
    await page.goto('/scan')
    await page.getByRole('button', { name: 'Load card data' }).click()
    await page.getByRole('button', { name: 'Read card pictures' }).click()
    await expect(page.getByRole('region', { name: 'Camera' })).toBeVisible()
  })
})
