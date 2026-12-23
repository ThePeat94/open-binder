import { beforeEach, describe, expect, it } from 'vitest'
import { type NewEntry, newEntrySchema } from '../shared/collections.ts'
import { type MoversSearch, moversSearchSchema } from '../shared/prices.ts'
import { addEntry, createCollection, deleteEntry, listCollections } from './collections.ts'
import { openDb, setMeta } from './db.ts'
import { getPriceHistory, getPriceMovers, getValueHistory, recordPrices } from './prices.ts'
import type { ScryfallCard } from './scryfall.ts'
import { insertCards, scryfallCard } from './testing/cards.ts'

type Prices = { eur?: number | null; eur_foil?: number | null }

const [bolt, ring, penny] = ['Bolt', 'Ring', 'Penny'].map((name) => scryfallCard({ name })) as [
  ScryfallCard,
  ScryfallCard,
  ScryfallCard,
]

let db: ReturnType<typeof openDb>

beforeEach(() => {
  db = openDb(':memory:')
  insertCards(db, [bolt, ring, penny])
})

async function record(date: string, prices: [ScryfallCard, Prices][]) {
  for (const [card, { eur = null, eur_foil = null }] of prices) {
    db.prepare('UPDATE cards SET eur = ?, eur_foil = ? WHERE id = ?').run(eur, eur_foil, card.id)
  }
  setMeta(db, 'cards_updated_at', `${date}T10:00:00Z`)
  await recordPrices(db)
}

const add = (card: ScryfallCard, input: Partial<NewEntry> = {}) =>
  addEntry(db, newEntrySchema.parse({ cardId: card.id, ...input }))

describe('getPriceHistory', () => {
  it('starts with the first price and lists only finishes that have one', async () => {
    await record('2026-12-20', [[ring, { eur: 1 }]])
    await record('2026-12-21', [[bolt, { eur: 2.5 }]])
    await record('2026-12-23', [[bolt, { eur: null, eur_foil: 9.99 }]])
    expect(getPriceHistory(db, bolt.id)).toEqual({
      days: ['2026-12-21', '2026-12-23'],
      series: [
        { finish: 'nonfoil', prices: [2.5, null] },
        { finish: 'foil', prices: [null, 9.99] },
      ],
    })
  })

  it('is empty for a card that never had a price', async () => {
    await record('2026-12-20', [[ring, { eur: 1 }]])
    expect(getPriceHistory(db, bolt.id)).toEqual({ days: [], series: [] })
  })
})

describe('getValueHistory', () => {
  it('values the cards of today on earlier days, by finish and collection', async () => {
    const box = createCollection(db, 'Box')
    add(bolt, { collectionId: box.id, quantity: 3 })
    add(bolt, { collectionId: box.id, finish: 'foil' })
    add(ring, { collectionId: createCollection(db, 'Ordner').id })
    const prices: [ScryfallCard, Prices][] = [[ring, { eur: 7 }]]
    await record('2026-12-20', [...prices, [bolt, { eur: 1, eur_foil: 10 }]])
    await record('2026-12-21', [...prices, [bolt, { eur: 2, eur_foil: 10 }]])

    expect(getValueHistory(db, box.id)).toEqual({
      days: ['2026-12-20', '2026-12-21'],
      values: [13, 16],
      cards: 4,
      unpriced: 0,
    })
    expect(getValueHistory(db).values).toEqual([20, 23])
  })

  it('ends with the value shown in the list of collections', async () => {
    add(bolt, { quantity: 2 })
    add(ring)
    await record('2026-12-20', [
      [bolt, { eur: 1.15 }],
      [ring, { eur: 30 }],
    ])
    await record('2026-12-21', [
      [bolt, { eur: 1.2 }],
      [ring, { eur: null }],
    ])
    const history = getValueHistory(db)
    expect(history).toMatchObject({ values: [2.3, 2.4], cards: 3, unpriced: 1 })
    expect(listCollections(db)[0]?.value).toBeCloseTo(history.values.at(-1) as number)
  })

  it('does not jump when a card gets its first price or misses one', async () => {
    add(bolt)
    add(ring)
    await record('2026-12-20', [[bolt, { eur: 1 }]])
    await record('2026-12-21', [[ring, { eur: 50 }]])
    await record('2026-12-22', [[ring, { eur: null }]])
    await record('2026-12-23', [[ring, { eur: 51 }]])
    expect(getValueHistory(db).values).toEqual([51, 51, 52, 52])
  })
})

describe('getPriceMovers', () => {
  const movers = (search: Partial<MoversSearch> = {}) =>
    getPriceMovers(db, { ...moversSearchSchema.parse({}), ...search })

  beforeEach(async () => {
    await record('2026-11-20', [
      [bolt, { eur: 1, eur_foil: 40 }],
      [ring, { eur: 20 }],
      [penny, { eur: 0.02 }],
    ])
    await record('2026-12-15', [[bolt, { eur: 1.5, eur_foil: 40 }]])
    await record('2026-12-23', [
      [bolt, { eur: 3, eur_foil: 30 }],
      [ring, { eur: 25 }],
      [penny, { eur: 0.2 }],
    ])
  })

  it('ranks owned cards by percent or amount and leaves out cent cards', () => {
    add(bolt, { quantity: 4 })
    add(bolt, { finish: 'foil' })
    add(ring)
    add(penny)
    expect(movers({ days: 30 })).toMatchObject({
      from: '2026-11-20',
      to: '2026-12-23',
      gains: [
        { card: { name: 'Bolt' }, finish: 'nonfoil', quantity: 4, before: 1, now: 3, change: 2, percent: 200 },
        { card: { name: 'Ring' }, change: 5, percent: 25 },
      ],
      losses: [{ card: { name: 'Bolt' }, finish: 'foil', change: -10, percent: -25 }],
    })
    expect(movers({ days: 30, by: 'amount' }).gains.map(({ card }) => card.name)).toEqual(['Ring', 'Bolt'])
    expect(movers({ days: 30, min: 0 }).gains[0]?.card.name).toBe('Penny')
    expect(movers({ days: 30, limit: 1 }).gains).toHaveLength(1)
  })

  it('compares with the recorded day that is closest to the period', () => {
    const entry = add(bolt)
    expect(movers()).toMatchObject({ from: '2026-12-15', gains: [{ percent: 100 }] })
    deleteEntry(db, entry.id)
    expect(movers()).toMatchObject({ gains: [], losses: [] })
  })
})

it('has no movers on the first day', async () => {
  add(bolt)
  await record('2026-12-23', [[bolt, { eur: 1 }]])
  expect(getPriceMovers(db, moversSearchSchema.parse({}))).toEqual({ from: null, to: null, gains: [], losses: [] })
})
