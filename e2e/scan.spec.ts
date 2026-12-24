import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createArtworkIndex } from '../server/scan/artworks.ts'
import { insertCards } from '../server/testing/cards.ts'
import { madeUpCard, madeUpPictures, writeFilm } from './cardPictures.ts'
import { test as base, expect, goTo, panel } from './fixtures.ts'

const [BORDERLESS, MODERN, OLD, UNSEEN] = [1, 5, 3, 8]

const test = base.extend<object, { film: string }>({
  /** Three cards one after another, then an empty table until the test is over. */
  film: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
    async ({}, use, { project }) => {
      const directory = mkdtempSync(join(tmpdir(), 'deck-tracker-film-'))
      const film = join(directory, 'cards.mjpeg')
      const scenes: Parameters<typeof writeFilm>[1] = [
        [null, 0.5],
        [BORDERLESS, 2.5],
        [null, 1.2],
        [MODERN, 2.5],
        [null, 1.2],
        [OLD, 2.5],
        [null, 20],
      ]
      await writeFilm(film, scenes, project.name === 'desktop' ? 'desktop' : 'phone')
      await use(film)
      rmSync(directory, { recursive: true })
    },
    { scope: 'worker' },
  ],
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  pictures: async ({}, use) => use(madeUpPictures),
})

test.use({
  launchOptions: async ({ film }, use) =>
    use({
      executablePath: process.env.CHROMIUM_PATH,
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-video-capture=${film}`,
      ],
    }),
})

test('reads the card pictures once, then collects every card in front of the camera once', async ({
  page,
  db,
  isMobile,
}) => {
  insertCards(db, [
    madeUpCard(BORDERLESS),
    madeUpCard(MODERN),
    madeUpCard(MODERN, { set: 'abc', collector_number: '12', released_at: '2024-01-01' }),
    madeUpCard(OLD),
    madeUpCard(UNSEEN),
  ])
  await page.goto('/')
  await goTo(page, 'Scan')
  await expect(page.getByRole('heading', { name: 'Read the card pictures once' })).toBeVisible()
  await page.getByRole('button', { name: 'Read card pictures' }).click()

  const status = page.getByRole('status')
  await expect(status).toContainText('Ossardra Elquil')
  await expect(status).toContainText('Halosul Halnor')
  await expect(status).toContainText('1XK #197')
  await expect(status).toContainText('Fenel Nortor')
  await page.waitForTimeout(2500)
  const entries = db.prepare(
    'SELECT name, set_code, quantity FROM entries JOIN cards ON cards.id = card_id ORDER BY name',
  )
  expect(entries.all()).toEqual([
    { name: 'Fenel Nortor', set_code: '3mp', quantity: 1 },
    { name: 'Halosul Halnor', set_code: '1xk', quantity: 1 },
    { name: 'Ossardra Elquil', set_code: 'vc2', quantity: 1 },
  ])

  await page.getByRole('button', { name: '3 cards scanned' }).click()
  const list = page.getByRole('region', { name: 'Scanned cards' })
  await expect(list.getByRole('heading', { name: '3 cards, €4.50' })).toBeVisible()
  const places = () =>
    db
      .prepare('SELECT DISTINCT name FROM entries JOIN collections ON collections.id = collection_id')
      .all()
      .map(({ name }) => name)
  expect(places()).toEqual(['Unsorted'])

  await list.getByRole('button', { name: 'Add to a collection' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add 3 cards' })
  await dialog.getByRole('textbox', { name: 'Name of the new collection' }).fill('Binder')
  await dialog.getByRole('button', { name: 'Create and add' }).click()
  await expect(page.getByText('Added 3 cards to “Binder”')).toBeVisible()
  await expect(page.getByRole('button', { name: '0 cards scanned' })).toBeVisible()
  await expect(list).toBeVisible({ visible: !isMobile })
  expect(places()).toEqual(['Binder'])

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: '3 cards scanned' })).toBeVisible()
  expect(places()).toEqual(['Unsorted'])
  if (isMobile) await page.getByRole('button', { name: '3 cards scanned' }).click()
  await list.getByText('Halosul Halnor').click()
  await expect(panel(page).getByRole('heading', { name: '1× in your collection' })).toBeVisible()
})

test('fills the screen and closes one thing after another when going back', async ({ page, db, isMobile }) => {
  insertCards(db, [madeUpCard(UNSEEN)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/sets')
  await goTo(page, 'Scan')

  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
  const railWidth = isMobile ? 0 : 80
  const camera = page.getByRole('region', { name: 'Camera' })
  await expect.poll(() => camera.boundingBox()).toEqual({ x: railWidth, y: 0, width: width - railWidth, height })
  await expect(page.getByRole('contentinfo')).toBeHidden()
  const isWithoutBars = () => page.evaluate(() => document.fullscreenElement !== null)
  await expect.poll(isWithoutBars).toBe(isMobile)
  await expect(page.getByRole('button', { name: 'Light', exact: true })).toBeHidden()

  await page.getByRole('radiogroup', { name: 'Finish' }).getByText('Foil').click()
  await page.getByRole('button', { name: 'Choose language and condition' }).click()
  const settings = page.getByRole('combobox', { name: 'Language' })
  await expect(settings).toBeVisible()
  await page.getByRole('button', { name: 'Tips for scanning' }).click()
  const tips = page.getByRole('dialog', { name: 'Tips for scanning' })
  await expect(tips).toContainText('Printing guessed')
  await page.goBack()
  await expect(tips).toBeHidden()
  await expect(settings).toBeHidden()

  const list = page.getByRole('region', { name: 'Scanned cards' })
  const openList = page.getByRole('button', { name: '0 cards scanned' })
  await openList.click()
  await expect(list).toBeVisible()
  await page.goBack()
  await expect(list).toBeHidden()
  await openList.click()
  await page.getByRole('button', { name: 'Close list' }).click()
  await expect(list).toBeHidden()

  await page.getByRole('button', { name: 'Close scanner' }).click()
  await expect(page).toHaveURL(/\/sets$/)
  await expect.poll(isWithoutBars).toBe(false)
})

test('enlarges the camera image by hand and remembers how much', async ({ page, db, isMobile }) => {
  insertCards(db, [madeUpCard(UNSEEN)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  const width = async () => (await page.locator('video').boundingBox())?.width ?? 0
  const zoom = page.getByRole('group', { name: 'Zoom' })
  await expect(zoom).toContainText('1×')
  const camera = isMobile ? 1080 / 1920 : 1280 / 720
  const view = await page.getByRole('region', { name: 'Camera' }).boundingBox()
  const normal = Math.max(view?.width ?? 0, (view?.height ?? 0) * camera)
  await expect.poll(width).toBeCloseTo(normal, 0)

  await zoom.getByRole('button', { name: 'Zoom in' }).click()
  await zoom.getByRole('button', { name: 'Zoom in' }).click()
  await expect(zoom).toContainText('1.2×')
  await expect.poll(width).toBeCloseTo(normal * 1.2, 0)
  await page.reload()
  await expect(zoom).toContainText('1.2×')
  await zoom.getByRole('button', { name: 'back to 1×' }).click()
  await zoom.getByRole('button', { name: 'Zoom out' }).click()
  await expect.poll(width).toBeCloseTo(normal * 0.9, 0)
})

test('closes to the collection when the scanner was the first page', async ({ page, db }) => {
  insertCards(db, [madeUpCard(UNSEEN)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.goto('/scan')
  await page.getByRole('button', { name: 'Close scanner' }).click()
  await expect(page).toHaveURL(/\/collections$/)
})

test('switches the light of the camera when it has one', async ({ page, db }) => {
  insertCards(db, [madeUpCard(UNSEEN)])
  await createArtworkIndex(db, madeUpPictures).run()
  await page.addInitScript(() => {
    MediaStreamTrack.prototype.getCapabilities = () => ({ torch: true }) as MediaTrackCapabilities
    MediaStreamTrack.prototype.applyConstraints = async (constraints) => console.log(JSON.stringify(constraints))
  })
  const switched: string[] = []
  page.on('console', (message) => message.text().includes('torch') && switched.push(message.text()))
  await page.goto('/scan')
  const light = page.getByRole('button', { name: 'Light', exact: true })
  await light.click()
  await expect(light).toHaveAttribute('aria-pressed', 'true')
  await light.click()
  await expect(light).toHaveAttribute('aria-pressed', 'false')
  expect(switched).toEqual(['{"advanced":[{"torch":true}]}', '{"advanced":[{"torch":false}]}'])
})
