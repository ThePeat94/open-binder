import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
      await writeFilm(film, scenes, project.name === 'desktop')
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

test('reads the card pictures once, then collects every card in front of the camera once', async ({ page, db }) => {
  insertCards(db, [
    madeUpCard(BORDERLESS),
    madeUpCard(MODERN),
    madeUpCard(MODERN, { set: 'abc', collector_number: '12', released_at: '2024-01-01' }),
    madeUpCard(OLD),
    madeUpCard(UNSEEN),
  ])
  await page.goto('/')
  await goTo(page, 'Scannen')
  await expect(page.getByRole('heading', { name: 'Einmal die Kartenbilder einlesen' })).toBeVisible()
  await page.getByRole('button', { name: 'Kartenbilder einlesen' }).click()

  const status = page.getByRole('status')
  await expect(status).toContainText('Ossardra Elquil')
  await expect(status).toContainText('Halosul Halnor')
  await expect(status).toContainText('1XK #197')
  await expect(status).toContainText('Fenel Nortor')
  await expect(page.getByRole('heading', { name: '3 Karten, 4,50 €' })).toBeVisible()
  await page.waitForTimeout(2500)
  const entries = db.prepare(
    'SELECT name, set_code, quantity FROM entries JOIN cards ON cards.id = card_id ORDER BY name',
  )
  expect(entries.all()).toEqual([
    { name: 'Fenel Nortor', set_code: '3mp', quantity: 1 },
    { name: 'Halosul Halnor', set_code: '1xk', quantity: 1 },
    { name: 'Ossardra Elquil', set_code: 'vc2', quantity: 1 },
  ])

  await goTo(page, 'Sammlung')
  await goTo(page, 'Scannen')
  await page.getByRole('region', { name: 'Gescannte Karten' }).getByText('Halosul Halnor').click()
  await expect(panel(page).getByRole('heading', { name: '1× in deiner Sammlung' })).toBeVisible()
})
