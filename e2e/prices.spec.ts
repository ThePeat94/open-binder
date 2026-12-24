import type { DatabaseSync } from 'node:sqlite'
import { addEntry, createCollection } from '../server/collections.ts'
import { IDENTIFIERS_URL } from '../server/mtgjson.ts'
import { recordDay } from '../server/testing/prices.ts'
import { newEntrySchema } from '../shared/collections.ts'
import { expect, panel, test } from './fixtures.ts'

const OFFER = 'Preise der letzten 90 Tage laden'

const printing = (db: DatabaseSync, set: string) =>
  db.prepare('SELECT id FROM cards WHERE set_code = ?').get(set) as { id: string }

function collect(db: DatabaseSync) {
  const { id: collectionId } = createCollection(db, 'Ordner')
  const [bolt, ring] = [printing(db, 'clu'), printing(db, 'blc')]
  for (const [card, quantity] of [[bolt, 2] as const, [ring, 1] as const]) {
    addEntry(db, newEntrySchema.parse({ cardId: card.id, collectionId, quantity }))
  }
  return { collectionId, bolt, ring }
}

async function recordMonth(db: DatabaseSync) {
  const { collectionId, bolt, ring } = collect(db)
  await recordDay(db, '2026-11-23', [
    [bolt, { eur: 2, eur_foil: 4 }],
    [ring, { eur: 30 }],
  ])
  await recordDay(db, '2026-12-16', [
    [bolt, { eur: 1, eur_foil: 5 }],
    [ring, { eur: 25 }],
  ])
  await recordDay(db, '2026-12-23', [
    [bolt, { eur: 1.5, eur_foil: 5.5 }],
    [ring, { eur: 20 }],
  ])
  return collectionId
}

test('shows how the price of a card has changed', async ({ page, db }) => {
  await recordMonth(db)
  await page.goto('/cards?q=bolt')
  await page.getByRole('button', { name: /Lightning Bolt/ }).click()
  const curve = panel(page).getByRole('slider', { name: 'Preisverlauf von Lightning Bolt' })
  await expect(curve).toHaveAttribute('aria-valuetext', /^23\. Dez\. 2026, Normal 1,50\s€, Foil 5,50\s€$/)
  await curve.press('ArrowLeft')
  await expect(curve).toHaveAttribute('aria-valuetext', /^16\. Dez\. 2026, Normal 1,00\s€, Foil 5,00\s€$/)
})

test('shows the value over time and the biggest price changes', async ({ page, db }) => {
  await recordMonth(db)
  await page.goto('/collections')
  const value = page.getByRole('slider', { name: 'Wertverlauf' })
  await expect(value).toHaveAttribute('aria-valuetext', /^23\. Dez\. 2026, Wert 23,00\s€$/)
  await value.press('Home')
  await expect(value).toHaveAttribute('aria-valuetext', /^23\. Nov\. 2026, Wert 34,00\s€$/)

  const movers = page.getByRole('region', { name: 'Größte Preisänderungen' })
  await expect(movers.getByText('Preis pro Karte am 16.12.2026 und am 23.12.2026')).toBeVisible()
  await expect(movers.getByRole('button', { name: /Lightning Bolt/ })).toContainText('+50,0 %')
  await expect(movers.getByRole('button', { name: /Sol Ring/ })).toContainText('-20,0 %')

  await movers.getByText('30 Tage').click()
  await movers.getByText('Euro', { exact: true }).click()
  await expect(page).toHaveURL(/\/collections\?days=30&by=amount$/)
  await page.reload()
  await expect(movers.getByText('Preis pro Karte am 23.11.2026 und am 23.12.2026')).toBeVisible()
  await expect(movers.getByRole('button', { name: /Lightning Bolt/ })).toContainText('-0,50 €')
  await movers.getByRole('button', { name: /Sol Ring/ }).click()
  await expect(panel(page).getByRole('slider', { name: 'Preisverlauf von Sol Ring' })).toBeVisible()
  await page.goBack()
  await expect(panel(page)).toBeHidden()
  await expect(page).toHaveURL(/\/collections\?days=30&by=amount$/)
})

test('unfolds the value over time of one collection and keeps it open', async ({ page, db }) => {
  const id = await recordMonth(db)
  await page.goto(`/collections/${id}`)
  const value = page.getByRole('slider', { name: 'Wertverlauf' })
  await expect(page.getByRole('button', { name: 'Wertverlauf' })).toHaveAttribute('aria-expanded', 'false')
  await expect(value).toBeHidden()
  await page.getByRole('button', { name: 'Wertverlauf' }).click()
  await expect(value).toHaveAttribute('aria-valuetext', /^23\. Dez\. 2026, Wert 23,00\s€$/)
  await page.reload()
  await expect(value).toBeVisible()
})

test('explains why there is no curve on the first day', async ({ page, db }) => {
  collect(db)
  await recordDay(db, '2026-12-23')
  await page.goto('/collections')
  await expect(page.getByText('Bisher sind nur die Preise vom 23.12.2026 gespeichert.')).toBeVisible()
  await expect(page.getByRole('slider')).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Größte Preisänderungen' })).toBeHidden()
})

test('says why older prices could not be loaded', async ({ page, db }) => {
  collect(db)
  await recordDay(db, '2026-12-23')
  await page.goto('/collections')
  await expect(page.getByText('Optional: Cardmarket-Preise von MTGJSON, einmalig rund 150 MB.')).toBeVisible()
  await page.getByRole('button', { name: OFFER }).click()
  await expect(page.getByRole('alert')).toHaveText('MTGJSON ist nicht erreichbar. Prüfe die Internetverbindung.')
  await expect(page.getByRole('button', { name: OFFER })).toBeEnabled()
})

test.describe('older prices', () => {
  let download = Promise.withResolvers<void>()
  test.beforeEach(() => {
    download = Promise.withResolvers()
  })

  test.use({
    mtgjson: async ({ db }, use) => {
      const { id } = printing(db, 'clu')
      const days = Array.from({ length: 90 }, (_, index) => new Date(Date.UTC(2026, 8, 24 + index)))
      const normal = Object.fromEntries(days.map((day) => [day.toISOString().slice(0, 10), 0.5]))
      const prices = JSON.stringify({
        meta: {},
        data: { bolt: { paper: { cardmarket: { currency: 'EUR', retail: { normal } } } } },
      })
      const half = prices.length / 2
      await use(async (url) => {
        if (String(url) === IDENTIFIERS_URL) return new Response(`scryfallId,uuid\n${id},bolt`)
        const body = new ReadableStream<Uint8Array>({
          async start(controller) {
            controller.enqueue(Buffer.from(prices.slice(0, half)))
            await download.promise
            controller.enqueue(Buffer.from(prices.slice(half)))
            controller.close()
          },
        })
        return new Response(body, { headers: { 'content-length': String(prices.length) } })
      })
    },
  })

  test('are loaded on request and turn the first day into a curve', async ({ page, db }) => {
    collect(db)
    await recordDay(db, '2026-12-23')
    await page.goto('/collections')
    await page.getByRole('button', { name: OFFER }).click()
    await expect(page.getByText('Preise werden geladen: 50 %.')).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Preise werden geladen' })).toBeVisible()
    download.resolve()
    await expect(page.getByText('Der Preisverlauf reicht jetzt bis zum 24.09.2026 zurück.')).toBeVisible()
    await expect(page.getByRole('slider', { name: 'Wertverlauf' })).toBeVisible()
    await expect(page.getByRole('button', { name: OFFER })).toBeHidden()
  })
})
