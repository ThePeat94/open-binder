import type { Page } from '@playwright/test'
import { SOUNDS, secondsOf } from '../src/features/scan/sounds/sounds.ts'
import { testWithCamera as test } from './camera.ts'
import { madeUpCard } from './cardPictures.ts'
import { expect } from './fixtures.ts'

const [CARD, OTHER] = [5, 8]
const REPRINT = { set: 'abc', collector_number: '12', released_at: '2024-01-01' }
const costs = (eur: string) => ({ prices: { eur } })

type Listening = Window & { played: number[] }

test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    const played: number[] = []
    Object.assign(window, { played })
    const { start } = AudioBufferSourceNode.prototype
    AudioBufferSourceNode.prototype.start = function (...when) {
      if (this.context instanceof AudioContext) played.push(this.buffer?.duration ?? 0)
      start.apply(this, when)
    }
  }),
)

/** Every sound has its own length. */
const nameOf = (seconds: number) =>
  Object.entries(SOUNDS).find(([, strikes]) => Math.abs(secondsOf(strikes) - seconds) < 0.001)?.[0]
const played = async (page: Page) =>
  (await page.evaluate(() => (window as unknown as Listening).played)).map((seconds) => nameOf(seconds))

const latest = (page: Page) => page.getByRole('status')
const touch = (page: Page) => page.getByRole('region', { name: 'Camera' }).click({ position: { x: 5, y: 200 } })

test('ticks at once for every card and tells the value when the number is read', async ({ page, app, show }) => {
  await app.addCards([
    madeUpCard(CARD, costs('6.00')),
    madeUpCard(CARD, { ...REPRINT, ...costs('30.00') }),
    madeUpCard(OTHER, costs('0.50')),
  ])
  await app.readPictures()
  const { promise: canRead, resolve: letRead } = Promise.withResolvers<void>()
  await page.route('**/ocr/**', async (route) => {
    await canRead
    await route.continue()
  })
  await page.goto('/scan')
  await touch(page)
  await show(CARD)
  await expect(latest(page)).toContainText('Reading the number')
  expect(await played(page)).toEqual(['scan'])
  letRead()
  await expect(latest(page)).toContainText('€6.00')
  expect(await played(page)).toEqual(['scan', 'better'])

  await show(OTHER)
  await expect(latest(page)).toContainText('€0.50')
  expect(await played(page)).toEqual(['scan', 'better', 'scan'])
  await expect(page.getByRole('list', { name: 'Cards before that' }).getByRole('listitem')).toContainText('€6.00')
})

test('claims no value for a guessed printing and knocks when it has a question', async ({ page, app, show }) => {
  await app.addCards([
    madeUpCard(CARD, costs('30.00')),
    madeUpCard(CARD, { ...REPRINT, ...costs('30.00') }),
    madeUpCard(OTHER, { name: 'Twin One' }),
    madeUpCard(OTHER, { name: 'Twin Two', collector_number: '3', oracle_id: 'other' }),
  ])
  await app.readPictures()
  await page.route('**/ocr/**', (route) => route.abort())
  await page.goto('/scan')
  await touch(page)
  await show(CARD)
  await expect(latest(page)).toContainText('€30.00')
  expect(await played(page)).toEqual(['scan'])

  await show(OTHER)
  await expect(page.getByRole('region', { name: 'Unsure about a card' })).toBeVisible()
  expect(await played(page)).toEqual(['scan', 'question'])
})

test('is silent until the first touch without catching up, and when it is switched off', async ({
  page,
  app,
  show,
}) => {
  await app.addCards([madeUpCard(CARD, costs('25.00')), madeUpCard(OTHER, costs('25.00'))])
  await app.readPictures()
  /** What Playwright does in a page counts as a touch, so the browser would allow sound at once. */
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor() {
        super()
        void this.suspend()
      }
    }
  })
  await page.goto('/scan')
  await show(CARD)
  await expect(latest(page)).toContainText('€25.00')
  expect(await played(page)).toEqual([])
  /** This touch also scans the card again. */
  await touch(page)
  await expect.poll(() => played(page)).toEqual(['scan', 'best'])

  const sounds = page.getByRole('button', { name: 'Sounds' })
  await expect(sounds).toHaveAttribute('aria-pressed', 'true')
  await sounds.click()
  await show(OTHER)
  await expect(page.getByRole('button', { name: '2 cards scanned' })).toBeVisible()
  expect(await played(page)).toEqual(['scan', 'best'])
  await page.reload()
  await expect(sounds).toHaveAttribute('aria-pressed', 'false')
})
