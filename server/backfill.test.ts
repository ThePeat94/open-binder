import { gzipSync } from 'node:zlib'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createBackfill } from './backfill.ts'
import { openDb, setMeta } from './db.ts'
import { IDENTIFIERS_URL, PRICES_URL, readCardPrices } from './mtgjson.ts'
import { getPriceHistory, recordPrices } from './prices.ts'
import type { ScryfallCard } from './scryfall.ts'
import { insertCards, scryfallCard } from './testing/cards.ts'

const [bolt, delver, rare] = ['Bolt', 'Delver // Aberration', 'Rare'].map((name) =>
  scryfallCard({ name, prices: { eur: '2.00', eur_foil: null } }),
) as [ScryfallCard, ScryfallCard, ScryfallCard]

const identifiers = [
  'cardKingdomId,mcmId,scryfallId,uuid',
  `1,"2,3",${bolt.id},uuid-bolt`,
  `,,${delver.id},uuid-delver-a`,
  `,,${delver.id},uuid-delver-b`,
].join('\r\n')

type Retail = Record<string, Record<string, number>>
const cardmarket = (retail: Retail, currency = 'EUR') => ({
  mtgo: { cardhoarder: { currency: 'USD', retail: { normal: { '2026-12-20': 0.02 } } } },
  paper: { cardmarket: { currency, retail }, tcgplayer: { currency: 'USD', retail: { normal: { '2026-12-20': 9 } } } },
})
const allPrices = (data: Record<string, unknown>) =>
  JSON.stringify({ meta: { date: '2026-12-23', version: '5.3.2+20261223' }, data })

function fakeMtgjson(prices: Uint8Array | string, csv = identifiers) {
  return vi.fn(async (url: string | URL | Request) => {
    const body = { [IDENTIFIERS_URL]: gzipSync(csv), [PRICES_URL]: prices }[String(url)]
    return new Response(body as BodyInit, { headers: { 'content-length': String(body?.length) } })
  })
}

let db: ReturnType<typeof openDb>

async function recordOwnDay(date: string, eur: number | null) {
  db.prepare('UPDATE cards SET eur = ?').run(eur)
  setMeta(db, 'cards_updated_at', `${date}T10:00:00Z`)
  await recordPrices(db)
}

beforeEach(() => {
  db = openDb(':memory:')
  insertCards(db, [bolt, delver, rare])
})

const nonfoil = (card: ScryfallCard) => {
  const { days, series } = getPriceHistory(db, card.id)
  return days.map((day, index) => [day.slice(5), series.find(({ finish }) => finish === 'nonfoil')?.prices[index]])
}

describe('createBackfill', () => {
  it('fills days before and between our own and never changes ours', async () => {
    await recordOwnDay('2026-12-20', 2)
    await recordOwnDay('2026-12-23', 3)
    const prices = { '2026-12-18': 1, '2026-12-20': 99, '2026-12-21': 2.5, '2026-12-23': 99, '2026-12-24': 99 }
    const file = allPrices({ 'uuid-bolt': cardmarket({ normal: prices, foil: { '2026-12-18': 8 } }) })
    const backfill = createBackfill(db, fakeMtgjson(gzipSync(file)))
    expect(backfill.status()).toMatchObject({ from: '2026-12-20', missingDays: 89 })
    await backfill.run()

    expect(backfill.status()).toEqual({
      state: 'idle',
      percent: 99,
      error: null,
      from: '2026-12-18',
      missingDays: 87,
    })
    expect(nonfoil(bolt)).toEqual([
      ['12-18', 1],
      ['12-20', 2],
      ['12-21', 2.5],
      ['12-23', 3],
    ])
    expect(getPriceHistory(db, bolt.id).series[1]).toEqual({ finish: 'foil', prices: [8, null, null, null] })
  })

  it('does not invent prices for cards that MTGJSON does not have on a day', async () => {
    await recordOwnDay('2026-12-20', 2)
    await recordOwnDay('2026-12-23', 3)
    const file = allPrices({
      'uuid-bolt': cardmarket({ normal: { '2026-12-21': 5, '2026-12-22': 5 } }),
      'uuid-delver-a': cardmarket({ normal: { '2026-12-22': 7 } }),
      'uuid-delver-b': cardmarket({ normal: { '2026-12-22': 7 } }),
    })
    await createBackfill(db, fakeMtgjson(file)).run()
    expect(nonfoil(delver)).toEqual([
      ['12-20', 2],
      ['12-21', null],
      ['12-22', 7],
      ['12-23', 3],
    ])
    expect(nonfoil(rare)).toEqual([
      ['12-20', 2],
      ['12-21', null],
      ['12-22', null],
      ['12-23', 3],
    ])
  })

  it('keeps older backfilled days when it runs again', async () => {
    await recordOwnDay('2026-12-23', 3)
    const run = (normal: Record<string, number>) =>
      createBackfill(db, fakeMtgjson(allPrices({ 'uuid-bolt': cardmarket({ normal }) }))).run()
    await run({ '2026-12-20': 1, '2026-12-21': 1 })
    await run({ '2026-12-21': 1, '2026-12-22': 2 })
    expect(nonfoil(bolt)).toEqual([
      ['12-20', 1],
      ['12-21', 1],
      ['12-22', 2],
      ['12-23', 3],
    ])
  })

  it('shows nothing of a download that is cut off, also when some cards are already saved', async () => {
    await recordOwnDay('2026-12-23', 3)
    const before = getPriceHistory(db, bolt.id)
    const savedBytes = () => db.prepare('SELECT nonfoil FROM price_history WHERE card_id = ?').get(bolt.id)
    const bytesBefore = savedBytes()
    const others = Array.from({ length: 2000 }, (_, index) => `uuid-${index}`)
    const day = cardmarket({ normal: { '2026-12-20': 1 } })
    const file = gzipSync(allPrices({ 'uuid-bolt': day, ...Object.fromEntries(others.map((uuid) => [uuid, day])) }))
    const csv = [identifiers, ...others.map((uuid) => `,,scryfall-${uuid},${uuid}`)].join('\n')
    const backfill = createBackfill(db, fakeMtgjson(file.subarray(0, file.length - 20), csv))
    await backfill.run()
    expect(backfill.status()).toMatchObject({ state: 'failed', from: '2026-12-23' })
    expect(savedBytes()).not.toEqual(bytesBefore)
    expect(getPriceHistory(db, bolt.id)).toEqual(before)
  })

  it.each([
    ['prices in another currency', allPrices({ 'uuid-bolt': cardmarket({ normal: { '2026-12-20': 1 } }, 'USD') })],
    ['another structure', allPrices({ 'uuid-bolt': { cardmarket: [1, 2, 3] } })],
  ])('reports %s', async (_label, file) => {
    await recordOwnDay('2026-12-23', 3)
    const backfill = createBackfill(db, fakeMtgjson(file))
    await backfill.run()
    expect(backfill.status().error).toBe('MTGJSON liefert keine Cardmarket-Preise in Euro.')
  })

  it('reports an unknown card list and missing cards', async () => {
    const backfill = createBackfill(db, fakeMtgjson(allPrices({}), 'id,name\n1,Bolt'))
    await backfill.run()
    expect(backfill.status()).toMatchObject({ state: 'failed', error: 'Lade zuerst alle Karten.', from: null })
    await recordOwnDay('2026-12-23', 3)
    await backfill.run()
    expect(backfill.status().error).toBe('Die Kartenliste von MTGJSON hat ein unbekanntes Format.')
  })
})

describe('readCardPrices', () => {
  const readAll = async (file: AsyncIterable<Uint8Array>) => {
    const cards: [string, unknown][] = []
    for await (const card of readCardPrices(file)) cards.push(card)
    return cards
  }

  it('finds the same cards no matter where the stream is split', async () => {
    const data = { 'a{"': { paper: {} }, b: { mtgo: { x: ['}', '\\"]'] } }, c: {} }
    const bytes = Buffer.from(JSON.stringify({ meta: { date: 'x', version: '{' }, data }))
    for (const size of [1, 7, 64, bytes.length]) {
      const chunks = (async function* () {
        for (let start = 0; start < bytes.length; start += size) yield bytes.subarray(start, start + size)
      })()
      expect(Object.fromEntries(await readAll(chunks))).toEqual(data)
    }
  })

  it('notices a file that ends too early', async () => {
    const cut = (async function* () {
      yield Buffer.from('{"meta": {}, "data": {"a": {}, "b": {')
    })()
    await expect(readAll(cut)).rejects.toThrow('unvollständig')
  })
})
