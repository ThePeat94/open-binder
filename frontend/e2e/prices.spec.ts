import type { App } from './app.ts'
import { SAMPLE_CARDS, type ScryfallCard } from './cards.ts'
import { expect, goTo, panel, test } from './fixtures.ts'
import { answerInParts } from './upstream.ts'

const OFFER = 'Load prices of the last 90 days'

const printing = (set: string) => SAMPLE_CARDS.find((card) => card.set === set) as ScryfallCard
const [BOLT, RING] = [printing('clu'), printing('blc')]

/** Only the days that a test records have prices. */
test.use({ hasCards: false })

async function collect(app: App) {
  const collectionId = await app.createCollection('Binder')
  await app.add(BOLT, { collectionId, quantity: 2 })
  await app.add(RING, { collectionId })
  return collectionId
}

async function recordMonth(app: App) {
  await app.recordDay('2026-11-23', [
    [BOLT, { eur: '2', eur_foil: '4' }],
    [RING, { eur: '30' }],
  ])
  await app.recordDay('2026-12-16', [
    [BOLT, { eur: '1', eur_foil: '5' }],
    [RING, { eur: '25' }],
  ])
  await app.recordDay('2026-12-23', [
    [BOLT, { eur: '1.5', eur_foil: '5.5' }],
    [RING, { eur: '20' }],
  ])
  return collect(app)
}

async function recordFirstDay(app: App) {
  await app.recordDay('2026-12-23')
  await collect(app)
}

test('shows how the price of a card has changed', async ({ page, app }) => {
  await recordMonth(app)
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /^Lightning Bolt/ }).click()
  const curve = panel(page).getByRole('slider', { name: 'Price history of Lightning Bolt' })
  await expect(curve).toHaveAttribute('aria-valuetext', /^23 Dec 2026, Normal €1\.50, Foil €5\.50$/)
  await curve.press('ArrowLeft')
  await expect(curve).toHaveAttribute('aria-valuetext', /^16 Dec 2026, Normal €1\.00, Foil €5\.00$/)
})

test('shows the value over time and the biggest price changes', async ({ page, app }) => {
  await recordMonth(app)
  await page.goto('/collections')
  const value = page.getByRole('slider', { name: 'Value over time' })
  await expect(value).toHaveAttribute('aria-valuetext', /^23 Dec 2026, Value €23\.00$/)
  await value.press('Home')
  await expect(value).toHaveAttribute('aria-valuetext', /^23 Nov 2026, Value €34\.00$/)

  await goTo(page, 'Home')
  await expect(page.getByText('32.4% less than 30 days ago')).toBeVisible()
  const movers = page.getByRole('region', { name: 'Biggest price changes' })
  await expect(movers.getByText('Price per card on 16 Dec 2026 and on 23 Dec 2026')).toBeVisible()
  await expect(movers.getByRole('button', { name: /Lightning Bolt/ })).toContainText('+50.0%')
  await expect(movers.getByRole('button', { name: /Sol Ring/ })).toContainText('-20.0%')

  await movers.getByText('30 days').click()
  await movers.getByText('Euros', { exact: true }).click()
  await expect(page).toHaveURL(/\/\?days=30&by=amount$/)
  await page.reload()
  await expect(movers.getByText('Price per card on 23 Nov 2026 and on 23 Dec 2026')).toBeVisible()
  await expect(movers.getByRole('button', { name: /Lightning Bolt/ })).toContainText('-€0.50')
  await movers.getByRole('button', { name: /Sol Ring/ }).click()
  await expect(panel(page).getByRole('slider', { name: 'Price history of Sol Ring' })).toBeVisible()
  await page.goBack()
  await expect(panel(page)).toBeHidden()
  await expect(page).toHaveURL(/\/\?days=30&by=amount$/)
})

test('unfolds the value over time of one collection and keeps it open', async ({ page, app }) => {
  const id = await recordMonth(app)
  await page.goto(`/collections/${id}`)
  const value = page.getByRole('slider', { name: 'Value over time' })
  await expect(page.getByRole('button', { name: 'Over time' })).toHaveAttribute('aria-expanded', 'false')
  await expect(value).toBeHidden()
  await page.getByRole('button', { name: 'Over time' }).click()
  await expect(value).toHaveAttribute('aria-valuetext', /^23 Dec 2026, Value €23\.00$/)
  await page.reload()
  await expect(value).toBeVisible()
})

test('shows the number of cards over time and remembers that', async ({ page, app }) => {
  const id = await recordMonth(app)
  await app.importList('Name,Quantity,Added\nSol Ring,4,2026-11-20T18:30:00.000Z\nLightning Bolt,1,2026-11-22')
  await page.goto('/collections')
  await expect(page.getByRole('slider', { name: 'Value over time' })).toBeVisible()
  await page.getByRole('radiogroup', { name: 'What the curve shows' }).getByText('Cards').click()
  const cards = page.getByRole('slider', { name: 'Cards over time' })
  await expect(cards).toHaveAttribute('aria-valuetext', /, In total 8 cards$/)
  await cards.press('Home')
  await expect(cards).toHaveAttribute('aria-valuetext', '19 Nov 2026, In total 0 cards')
  await cards.press('ArrowRight')
  await cards.press('ArrowRight')
  await expect(cards).toHaveAttribute('aria-valuetext', '21 Nov 2026, In total 4 cards')
  await expect(page.getByRole('region', { name: 'Over time' }).getByText('4 cards', { exact: true })).toBeVisible()

  await page.goto(`/collections/${id}`)
  await page.getByRole('button', { name: 'Over time' }).click()
  await expect(cards).toHaveAttribute('aria-valuetext', /, In total 3 cards$/)
})

test('explains why there is no curve on the first day', async ({ page, app }) => {
  await recordFirstDay(app)
  await page.goto('/collections')
  await expect(page.getByText('So far only the prices from 23 Dec 2026 are stored.')).toBeVisible()
  await expect(page.getByRole('slider')).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Biggest price changes' })).toBeHidden()
})

test('says why older prices could not be loaded', async ({ page, app }) => {
  await recordFirstDay(app)
  await page.goto('/collections')
  await expect(
    page.getByText('Optional: Cardmarket prices from MTGJSON, a one-time download of about 150 MB.'),
  ).toBeVisible()
  await page.getByRole('button', { name: OFFER }).click()
  await expect(page.getByRole('alert')).toHaveText('MTGJSON cannot be reached. Check the internet connection.')
  await expect(page.getByRole('button', { name: OFFER })).toBeEnabled()
})

test.describe('older prices', () => {
  let download = Promise.withResolvers<void>()
  test.beforeEach(() => {
    download = Promise.withResolvers()
  })

  test.use({
    // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
    mtgjson: async ({}, use) => {
      const days = Array.from({ length: 90 }, (_, index) => new Date(Date.UTC(2026, 8, 24 + index)))
      const normal = Object.fromEntries(days.map((day) => [day.toISOString().slice(0, 10), 0.5]))
      const prices = JSON.stringify({
        meta: {},
        data: { bolt: { paper: { cardmarket: { currency: 'EUR', retail: { normal } } } } },
      })
      await use(async (url) =>
        String(url).includes('cardIdentifiers')
          ? new Response(`scryfallId,uuid\n${BOLT.id},bolt`)
          : answerInParts(prices, 0.5, download.promise),
      )
    },
  })

  test('are loaded on request and turn the first day into a curve', async ({ page, app }) => {
    await recordFirstDay(app)
    await page.goto('/collections')
    await page.getByRole('button', { name: OFFER }).click()
    await expect(page.getByText('Loading prices: 50%.')).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Loading prices' })).toBeVisible()
    download.resolve()
    await expect(page.getByText('The price history now goes back to 24 Sept 2026.')).toBeVisible()
    await expect(page.getByRole('slider', { name: 'Value over time' })).toBeVisible()
    await expect(page.getByRole('button', { name: OFFER })).toBeHidden()
  })
})
