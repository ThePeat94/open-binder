import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test as base, expect, type Locator, type Page } from '@playwright/test'
import { type App, createApp } from './app.ts'
import { SAMPLE_CARDS } from './cards.ts'
import { createCertificate } from './certificate.ts'
import { startInterface } from './interface.ts'
import { createDatabase, dropDatabases, startProgram } from './program.ts'
import { createScryfall } from './scryfall.ts'
import { offline, startUpstream } from './upstream.ts'

type Options = {
  /** False for the very first start, before any cards were loaded. */
  hasCards: boolean
  /** For the command that starts the program. */
  args: string[]
  mtgjson: typeof fetch
  /** Answers when the program asks for card pictures. */
  pictures: typeof fetch
  /** Answers when the program asks for the names of cards in other languages. */
  names: typeof fetch
}

type Fixtures = {
  database: string
  /** Where the program keeps the access key. */
  dataDir: string
  app: App
}

const startPhoneInterface = async (program: string, dataDir: string) =>
  startInterface(
    program,
    join(dataDir, 'phones'),
    JSON.parse(await readFile(join(dataDir, 'phone', 'certificate.json'), 'utf8')),
  )

/** Every test gets its own program, interface and database. */
export const test = base.extend<Options & Fixtures>({
  hasCards: [true, { option: true }],
  args: [[], { option: true }],
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  mtgjson: async ({}, use) => use(offline),
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  pictures: async ({}, use) => use(offline),
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  names: async ({}, use) => use(offline),
  database: async ({ hasCards }, use) => {
    const database = await createDatabase(String(hasCards ? process.env.E2E_WITH_CARDS : process.env.E2E_EMPTY))
    await use(database)
    await dropDatabases(database)
  },
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
  dataDir: async ({}, use) => {
    const directory = await mkdtemp(join(tmpdir(), 'deck-tracker-data-'))
    await use(directory)
    await rm(directory, { recursive: true })
  },
  app: async ({ database, dataDir, args, mtgjson, pictures, names }, use) => {
    const scryfall = createScryfall(SAMPLE_CARDS)
    const upstream = await startUpstream((url, options) => {
      const { host, pathname } = new URL(String(url))
      if (host === 'mtgjson.com') return mtgjson(url, options)
      if (host === 'cards.scryfall.io') return pictures(url, options)
      return pathname.startsWith('/cards/') ? names(url, options) : scryfall.answer(url, options)
    })
    const program = await startProgram({ database, dataDir, args, upstream: upstream.url })
    const certificate = args.includes('--hosted') ? createCertificate(dataDir) : undefined
    const home = await startInterface(program.address, join(dataDir, 'home'), certificate)
    const phone = program.phoneAddress ? await startPhoneInterface(program.phoneAddress, dataDir) : null
    const stop = async () => {
      await Promise.all([home.stop(), phone?.stop(), program.stop()])
    }
    const app = createApp(program, scryfall)
    await use({ ...app, address: home.address, phoneAddress: phone?.address ?? '', stop })
    await stop()
    await upstream.stop()
  },
  baseURL: async ({ app }, use) => use(app.address),
  page: async ({ page }, use) => {
    const refused: string[] = []
    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) refused.push(message.text())
    })
    await page.route('https://cards.scryfall.io/**', (route) => route.abort())
    await use(page)
    expect(refused).toEqual([])
  },
})

export { expect }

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

export async function swipe(place: Locator, distance: number) {
  const at = (clientX: number) => ({ touches: [{ identifier: 1, clientX, clientY: 300 }] })
  await place.dispatchEvent('touchstart', at(200))
  await place.dispatchEvent('touchmove', at(200 + distance))
  await place.dispatchEvent('touchend', { touches: [] })
}
