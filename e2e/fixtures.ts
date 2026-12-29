import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { test as base, type Page } from '@playwright/test'
import { buildApp } from '../server/app.ts'
import { createBackfill } from '../server/backfill.ts'
import { openDb } from '../server/db.ts'
import type { Importer } from '../server/import.ts'
import { createLocalNames } from '../server/localNames.ts'
import { createArtworkIndex } from '../server/scan/artworks.ts'
import { insertCards, sampleCards } from '../server/testing/cards.ts'

const webRoot = join(import.meta.dirname, '..', 'dist')

type Fixtures = {
  db: DatabaseSync
  importer: Importer | undefined
  mtgjson: typeof fetch
  /** Answers the server's requests for card pictures. */
  pictures: typeof fetch
  /** Answers when the server asks for the names of cards in other languages. */
  names: typeof fetch
  baseURL: string
}

const offline: typeof fetch = async () => {
  throw new TypeError('fetch failed')
}

/** Every test gets its own server and database. */
export const test = base.extend<Fixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  db: async ({}, use) => {
    const db = openDb(':memory:')
    insertCards(db, sampleCards())
    await use(db)
    db.close()
  },
  importer: undefined,
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  mtgjson: async ({}, use) => use(offline),
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  pictures: async ({}, use) => use(offline),
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  names: async ({}, use) => use(offline),
  baseURL: async ({ db, importer, mtgjson, pictures, names }, use) => {
    const backfill = createBackfill(db, mtgjson)
    const artworks = createArtworkIndex(db, pictures, 0)
    const localNames = createLocalNames(db, names, 0)
    const app = buildApp({ db, webRoot, backfill, artworks, localNames, ...(importer && { importer }) })
    await use(await app.listen({ port: 0, host: '127.0.0.1' }))
    await app.close()
  },
  page: async ({ page }, use) => {
    await page.route('https://cards.scryfall.io/**', (route) => route.abort())
    await use(page)
  },
})

export { expect } from '@playwright/test'

export const search = (page: Page) => page.getByRole('textbox', { name: 'Search cards' })
export const panel = (page: Page) => page.getByRole('region', { name: 'Card details' })
export const inMain = (page: Page, text: string) => page.getByRole('main').getByText(text, { exact: true })
const areas = (page: Page) => page.getByRole('navigation', { name: 'Areas' })
export const goTo = (page: Page, area: string) => areas(page).getByRole('link', { name: area }).click()

/** Phones show the sets as the second page of the cards. */
export async function goToSets(page: Page, isMobile: boolean) {
  await goTo(page, isMobile ? 'Cards' : 'Sets')
  if (isMobile) await page.getByRole('radiogroup', { name: 'Cards' }).getByText('Sets').click()
}
