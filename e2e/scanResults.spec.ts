import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { buildApp } from '../server/app.ts'
import { createCollection } from '../server/collections.ts'
import { createImporter } from '../server/import.ts'
import { loadPhoneSetup } from '../server/phone.ts'
import { createArtworkIndex } from '../server/scan/artworks.ts'
import { insertCards } from '../server/testing/cards.ts'
import { testWithCamera as test } from './camera.ts'
import { madeUpCard, madeUpPictures } from './cardPictures.ts'
import { expect, goTo } from './fixtures.ts'

const [CARD, OTHER] = [5, 8]
/** So long a card has to be gone before it counts as the next copy, with some extra time for a busy computer. */
const AWAY = 2000
/** So soon after a new card, a tap still counts for the card before. */
const TAP_FOR_THE_CARD_BEFORE = 400

const latest = (page: Page) => page.getByRole('status')
const list = (page: Page) => page.getByRole('region', { name: 'Scanned cards' })
const finishOf = (place: Page | Locator, card: string) => place.getByRole('radiogroup', { name: `Finish of ${card}` })
const languageOf = (page: Page, card: string) => page.getByRole('radiogroup', { name: `Language of ${card}` })
const openList = (page: Page, cards: string) => page.getByRole('button', { name: `${cards} scanned` }).click()

test('scans a card as foil, keeps it after a reload and takes it back', async ({ page, db, show }) => {
  insertCards(db, [madeUpCard(CARD), madeUpCard(OTHER)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  await show(CARD)
  await expect(latest(page)).toContainText('1XK #197')
  await expect(latest(page)).toContainText('€1.50')
  await finishOf(page, 'Halosul Halnor').getByText('Foil').click()
  await expect(latest(page)).toContainText('€4.00')
  await page.reload()
  await expect(latest(page)).toContainText('Halosul Halnor')

  await openList(page, '1 card')
  await list(page).getByRole('button', { name: 'Discard all' }).click()
  await expect(page.getByText('Discarded 1 card')).toBeVisible()
  await expect(list(page).getByRole('heading', { name: /^0 cards/ })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).last().click()
  await list(page).getByRole('button', { name: 'Halosul Halnor: one more' }).click()
  await expect(list(page).getByRole('heading', { name: '2 cards, €8.00' })).toBeVisible()
  await page.getByRole('button', { name: 'Close list' }).click()

  await latest(page).locator('..').getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: '1 card scanned' })).toBeVisible()
  await latest(page).locator('..').getByRole('button', { name: 'Undo' }).click()
  await expect(latest(page)).toBeEmpty()
})

test('sets language and foil for every card of a mixed pile', async ({ page, db, show }) => {
  insertCards(db, [madeUpCard(CARD), madeUpCard(OTHER, { finishes: ['nonfoil'] })])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  const [first, second] = ['Halosul Halnor', 'Torven Yorzen']
  await show(CARD)
  await expect(latest(page)).toContainText(first)
  await finishOf(page, first).getByText('Foil').click()
  await page.getByRole('button', { name: `Other language for ${first}` }).click()
  await show(OTHER)
  await expect(latest(page)).toContainText(second)
  await page.getByRole('menuitem', { name: 'German' }).click()
  await expect(languageOf(page, first).getByRole('radio', { name: 'DE' })).toBeChecked()
  await expect(languageOf(page, second).getByRole('radio', { name: 'EN' })).toBeChecked()
  await expect(finishOf(page, second).getByRole('radio', { name: 'Normal' })).toBeChecked()
  await expect(finishOf(page, second).getByRole('radio', { name: 'Foil' })).toBeDisabled()

  const before = page.getByRole('list', { name: 'Cards before that' })
  await expect(before).toContainText(first)
  await expect(finishOf(page, first).getByRole('radio', { name: 'Foil' })).toBeChecked()
  await page.waitForTimeout(TAP_FOR_THE_CARD_BEFORE)
  await languageOf(page, second).getByText('DE').click()
  await expect(languageOf(page, second).getByRole('radio', { name: 'DE' })).toBeChecked()

  await openList(page, '2 cards')
  await expect(list(page).getByRole('button', { name: `Normal DE: change ${second}` })).toBeVisible()
  await list(page)
    .getByRole('button', { name: `${first}: one more` })
    .click()
  await list(page)
    .getByRole('button', { name: `Foil DE: change ${first}` })
    .click()
  await list(page).getByRole('button', { name: 'Cards: one less' }).click()
  await finishOf(list(page), first).getByText('Normal').click()
  await expect(list(page).getByRole('button', { name: `Normal DE: change ${first}` })).toBeVisible()
  await expect(list(page).getByRole('button', { name: `Foil DE: change ${first}` })).toBeVisible()
  await expect(list(page).getByRole('heading', { name: '3 cards, €7.00' })).toBeVisible()

  await list(page).getByRole('button', { name: 'Discard all' }).click()
  await page.getByRole('button', { name: 'Close list' }).click()
  await page.reload()
  await show(CARD)
  await expect(latest(page)).toContainText(first)
  await expect(languageOf(page, first).getByRole('radio', { name: 'EN' })).toBeChecked()
  await expect(languageOf(page, first).getByText('DE')).toBeVisible()
})

test('scans a card again after a tap on the camera image', async ({ page, db, show }) => {
  insertCards(db, [madeUpCard(CARD), madeUpCard(OTHER)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  await show(OTHER)
  await expect(latest(page)).toContainText('Torven Yorzen')
  await show(CARD)
  const card = 'Halosul Halnor'
  await expect(latest(page)).toContainText(card)
  await page.waitForTimeout(TAP_FOR_THE_CARD_BEFORE)
  await finishOf(page, card).getByText('Foil').click()
  await page.getByRole('button', { name: `Other language for ${card}` }).click()
  await expect(page.getByRole('menuitem', { name: 'Japanese' })).toBeVisible()
  await page.mouse.click(5, 200)
  await expect(page.getByRole('menu')).toBeHidden()
  await expect(finishOf(page, card).getByRole('radio', { name: 'Foil' })).toBeChecked()

  await page.getByRole('button', { name: 'Scan again' }).click()
  await expect(finishOf(page, card).getByRole('radio', { name: 'Normal' })).toBeChecked()
  await expect(latest(page)).toContainText(card)
  await expect(latest(page)).toContainText('1XK #197')
  await expect(page.getByRole('button', { name: '2 cards scanned' })).toBeVisible()
})

test.describe('with names in other languages', () => {
  test.use({
    // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
    names: async ({}, use) =>
      use(async (url) =>
        String(url).endsWith('/cards/1xk/197/de')
          ? Response.json({ printed_name: 'Ein Blick in die Weite' })
          : Response.json({}, { status: 404 }),
      ),
  })

  test('shows the name in the language that is set for the card', async ({ page, db, show }) => {
    insertCards(db, [madeUpCard(CARD), madeUpCard(OTHER)])
    await createArtworkIndex(db, madeUpPictures).run()
    const [english, german] = ['Halosul Halnor', 'Ein Blick in die Weite']
    await page.goto('/scan')
    await show(CARD)
    await expect(latest(page)).toContainText(`${english}1XK #197`)
    await page.getByRole('button', { name: `Other language for ${english}` }).click()
    await page.getByRole('menuitem', { name: 'German' }).click()
    await expect(latest(page)).toContainText(`${german}1XK #197`)
    await languageOf(page, german).getByText('EN').click()
    await expect(latest(page)).toContainText(`${english}1XK #197`)
    await languageOf(page, english).getByText('DE').click()
    await expect(latest(page)).toContainText(`${german}1XK #197`)

    await openList(page, '1 card')
    await expect(list(page).getByRole('button', { name: `Normal DE: change ${german}` })).toBeVisible()
    await list(page)
      .getByRole('button', { name: `${german} 1XK #197` })
      .click()
    await expect(page.getByRole('heading', { name: english })).toBeVisible()
  })
})

test('shows the picture and the name that is printed on the card', async ({ page, db, show }) => {
  insertCards(db, [madeUpCard(CARD, { flavor_name: 'Newfound Adventure' }), madeUpCard(OTHER)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.route(`https://cards.scryfall.io/thumb/${CARD}.webp`, async (route) => {
    const picture = await madeUpPictures(route.request().url())
    await route.fulfill({ contentType: 'image/webp', body: Buffer.from(await picture.arrayBuffer()) })
  })
  await page.goto('/scan')
  await show(CARD)
  await expect(latest(page)).toContainText('Newfound Adventure (Halosul Halnor)')

  await openList(page, '1 card')
  const row = list(page).getByRole('listitem')
  await expect(row.locator('img')).toHaveJSProperty('naturalWidth', 146)
  await expect(list(page).getByRole('button', { name: 'Newfound Adventure (Halosul Halnor) 1XK #197' })).toBeVisible()
  await row.click({ position: { x: 10, y: 20 } })
  await expect(page.getByRole('heading', { name: 'Newfound Adventure (Halosul Halnor)' })).toBeVisible()
})

test('adds a pile with one tap to the collection where the scan was started', async ({ page, db, show, isMobile }) => {
  insertCards(db, [madeUpCard(CARD), madeUpCard(OTHER)])
  await createArtworkIndex(db, madeUpPictures).run()
  const box = createCollection(db, 'Red binder')
  createCollection(db, 'Trade cards')
  const places = () =>
    db
      .prepare('SELECT collections.name, quantity FROM entries JOIN collections ON collections.id = collection_id')
      .all()
  await page.goto(`/collections/${box.id}`)
  await page.getByRole('link', { name: 'Scan cards' }).click()
  await show(CARD)
  await openList(page, '1 card')
  expect(places()).toEqual([])
  await list(page).getByRole('button', { name: 'Add to “Red binder”' }).click()
  await expect(page.getByText('Added 1 card to “Red binder”')).toBeVisible()
  await expect(page.getByRole('button', { name: '0 cards scanned' })).toBeVisible()
  expect(places()).toEqual([{ name: 'Red binder', quantity: 1 }])

  await page.getByRole('button', { name: 'Undo' }).last().click()
  if (isMobile) await openList(page, '1 card')
  await list(page).getByRole('button', { name: 'Choose another collection' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add 1 card' })
  await expect(dialog.getByRole('button', { name: /Red binder/ })).toBeHidden()
  await dialog.getByRole('button', { name: /Trade cards/ }).click()
  await expect(page.getByText('Added 1 card to “Trade cards”')).toBeVisible()
  expect(places()).toEqual([{ name: 'Trade cards', quantity: 1 }])
})

test('keeps what is in no collection yet when the scanner is closed, and reminds of it', async ({ page, db, show }) => {
  insertCards(db, [madeUpCard(CARD), madeUpCard(OTHER)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/collections')
  await goTo(page, 'Scan')
  await show(CARD)
  await expect(latest(page)).toContainText('Halosul Halnor')
  await page.getByRole('button', { name: 'Close scanner' }).click()
  await expect(page.getByRole('heading', { name: 'Your first collection' })).toBeVisible()
  expect(db.prepare('SELECT count(*) AS entries FROM entries').get()).toEqual({ entries: 0 })

  const reminder = page.getByRole('link', { name: 'Scan 1 card not in a collection yet' })
  await expect(reminder).toBeVisible()
  const later = await page.context().newPage()
  await later.goto(page.url())
  await page.close()
  await later.getByRole('link', { name: /not in a collection yet/ }).click()
  await expect(later.getByText('Halosul Halnor').first()).toBeVisible()
})

test('asks when two cards look the same and adds nothing by itself', async ({ page, db, show }) => {
  insertCards(db, [
    madeUpCard(CARD, { name: 'Twin One' }),
    madeUpCard(CARD, { name: 'Twin Two', collector_number: '3', oracle_id: 'other' }),
  ])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  const question = page.getByRole('region', { name: 'Unsure about a card' })

  await show(CARD)
  await expect(question).toBeVisible()
  await expect(page.getByRole('button', { name: '0 cards scanned' })).toBeVisible()
  await question.getByRole('button', { name: 'None of these' }).click()
  await expect(question).toBeHidden()

  await show(null)
  await page.waitForTimeout(AWAY)
  await show(CARD, 4)
  await question.getByRole('button', { name: 'Twin Two' }).click()
  await expect(latest(page)).toContainText('Twin Two')
  await expect(question).toBeHidden()
  await expect(page.getByRole('button', { name: '1 card scanned' })).toBeVisible()
})

test('lets the person correct the printing when the number is not readable', async ({ page, db, show }) => {
  insertCards(db, [
    madeUpCard(CARD),
    madeUpCard(CARD, { set: 'abc', set_name: 'Later Reprint', collector_number: '12', released_at: '2024-01-01' }),
  ])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.route('**/api/scan/ocr/**', (route) => route.abort())
  await page.goto('/scan')
  const printings = page.getByRole('list', { name: 'Printings of Halosul Halnor' }).first()

  await show(CARD)
  await expect(latest(page)).toContainText('ABC #12')
  await expect(printings).toBeHidden()
  await page.getByRole('button', { name: 'Other printing' }).click()
  await expect(printings.getByRole('button', { name: 'ABC #12' })).toHaveAttribute('aria-pressed', 'true')
  await printings.getByRole('button', { name: '1XK #197' }).click()
  await expect(latest(page)).toContainText('1XK #197')
  await expect(printings).toBeHidden()

  await show(null)
  await page.waitForTimeout(AWAY)
  await show(CARD, 4)
  await expect(latest(page)).toContainText('2× Halosul Halnor')
  await expect(latest(page)).toContainText('1XK #197')
  await openList(page, '2 cards')
  await page.getByRole('button', { name: 'Number not readable: check Halosul Halnor' }).click()
  await list(page)
    .getByRole('list', { name: /^Printings/ })
    .getByRole('button', { name: 'ABC #12' })
    .click()
  await expect(list(page).getByText('ABC #12')).toBeVisible()
  await expect(list(page).getByRole('heading', { name: '2 cards, €3.00' })).toBeVisible()
  await page.getByRole('button', { name: 'Close list' }).click()

  await page.getByRole('button', { name: 'Other printing' }).click()
  await printings.getByRole('button', { name: '1XK #197' }).click()
  await expect(latest(page)).toContainText('1XK #197')
  await openList(page, '2 cards')
  await expect(list(page).getByText(/#(12|197),/)).toHaveCount(2)
})

test('says what to do when the camera is not allowed, and tries again', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.addInitScript(() => {
    const { getUserMedia } = navigator.mediaDevices
    navigator.mediaDevices.getUserMedia = async (...wanted) => {
      if (sessionStorage.getItem('allowed')) return getUserMedia(...wanted)
      throw new DOMException('', 'NotAllowedError')
    }
  })
  await page.goto('/scan')
  await expect(page.getByText('The browser is not allowed to use the camera')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Find cards by name' })).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('allowed', 'yes'))
  await page.getByRole('button', { name: 'Try the camera again' }).click()
  await expect(page.getByRole('button', { name: '0 cards scanned' })).toBeVisible()
})

test('points to the phone mode when the connection is not secure', async ({ page, db }) => {
  insertCards(db, [madeUpCard(CARD)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }))
  await page.goto('/scan')
  await expect(page.getByText('npm run phone')).toBeVisible()
})

test.describe('in phone mode', () => {
  test.use({ ignoreHTTPSErrors: true })

  test('reads the small print although every request needs the access key', async ({ page, db, show }) => {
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
      await show(CARD)
      await expect(latest(page)).toContainText('1XK #197')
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
