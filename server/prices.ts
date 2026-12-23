import type { DatabaseSync } from 'node:sqlite'
import { setImmediate } from 'node:timers/promises'
import { FINISHES, type Finish } from '../shared/collections.ts'
import type { MoversSearch, PriceHistory, PriceMover, PriceMovers, ValueHistory } from '../shared/prices.ts'
import { getMeta, transaction } from './db.ts'
import { appendPrice, packPrices, pricesOn, toCents, toDate, toDay, unpackPrices } from './priceSeries.ts'
import type { CardRow } from './scryfall.ts'
import { toSummary } from './summary.ts'

export type PriceRow = Record<Finish, Uint8Array | null>

const CHUNK_SIZE = 2000
export const SAVE_HISTORY = `INSERT INTO price_history (card_id, nonfoil, foil, etched) VALUES (?, ?, ?, ?)
  ON CONFLICT (card_id) DO UPDATE SET nonfoil = excluded.nonfoil, foil = excluded.foil, etched = excluded.etched`

export function isRecorded(db: DatabaseSync, day: number): boolean {
  return db.prepare(`SELECT 1 FROM price_days WHERE day = ? AND source = 'scryfall'`).get(day) !== undefined
}

/**
 * Adds the prices of the current card data to the history, for the day this data is from. The day only counts as
 * recorded once every card is done.
 */
export async function recordPrices(db: DatabaseSync): Promise<void> {
  const updatedAt = getMeta(db, 'cards_updated_at')
  if (!updatedAt) return
  const day = toDay(updatedAt)
  const nextCards = db.prepare(
    `SELECT cards.rowid AS position, id, eur, eur_foil, eur_etched, nonfoil, foil, etched
     FROM cards LEFT JOIN price_history ON card_id = id
     WHERE cards.rowid > ? ORDER BY cards.rowid LIMIT ${CHUNK_SIZE}`,
  )
  const save = db.prepare(SAVE_HISTORY)
  let position = 0
  while (true) {
    const cards = nextCards.all(position) as (PriceRow & {
      position: number
      id: string
      eur: number | null
      eur_foil: number | null
      eur_etched: number | null
    })[]
    transaction(db, () => {
      for (const card of cards) {
        const next = [
          extend(card.nonfoil, day, card.eur),
          extend(card.foil, day, card.eur_foil),
          extend(card.etched, day, card.eur_etched),
        ] as const
        if (next.some(({ changed }) => changed)) save.run(card.id, next[0].bytes, next[1].bytes, next[2].bytes)
      }
    })
    const last = cards.at(-1)
    if (!last) break
    position = last.position
    await setImmediate()
  }
  db.prepare(`INSERT OR REPLACE INTO price_days (day, source) VALUES (?, 'scryfall')`).run(day)
}

function extend(bytes: Uint8Array | null, day: number, price: number | null) {
  const before = unpackPrices(bytes)
  const after = appendPrice(before, day, toCents(price))
  const changed = after.length !== before.length || after.at(-1)?.cents !== before.at(-1)?.cents
  return { bytes: packPrices(after), changed }
}

function listDays(db: DatabaseSync): number[] {
  return (db.prepare('SELECT day FROM price_days ORDER BY day').all() as { day: number }[]).map(({ day }) => day)
}

const toEuros = (cents: number) => cents / 100

export function getPriceHistory(db: DatabaseSync, cardId: string): PriceHistory {
  const row = db.prepare('SELECT nonfoil, foil, etched FROM price_history WHERE card_id = ?').get(cardId)
  if (!row) return { days: [], series: [] }
  const days = listDays(db)
  const all = FINISHES.map((finish) => ({ finish, cents: pricesOn(unpackPrices((row as PriceRow)[finish]), days) }))
  const first = days.findIndex((_, index) => all.some(({ cents }) => typeof cents[index] === 'number'))
  if (first < 0) return { days: [], series: [] }
  return {
    days: days.slice(first).map(toDate),
    series: all
      .filter(({ cents }) => cents.some((value) => value !== null))
      .map(({ finish, cents }) => ({
        finish,
        prices: cents.slice(first).map((value) => (value === null ? null : toEuros(value))),
      })),
  }
}

type OwnedPrint = { cardId: string; finish: Finish; quantity: number; cents: (number | null)[] }

/** Copies are counted per printing and finish, with the prices of the given days. */
function listOwnedPrices(db: DatabaseSync, collection: number | undefined, days: number[]): OwnedPrint[] {
  const rows = db
    .prepare(
      `SELECT entries.card_id AS cardId, finish, sum(quantity) AS quantity,
              CASE finish WHEN 'foil' THEN foil WHEN 'etched' THEN etched ELSE nonfoil END AS bytes
       FROM entries LEFT JOIN price_history ON price_history.card_id = entries.card_id
       WHERE :collection IS NULL OR collection_id = :collection
       GROUP BY entries.card_id, finish`,
    )
    .all({ collection: collection ?? null }) as {
    cardId: string
    finish: Finish
    quantity: number
    bytes: Uint8Array | null
  }[]
  return rows.map(({ bytes, ...row }) => ({ ...row, cents: pricesOn(unpackPrices(bytes), days) }))
}

/**
 * Follows the cards of today's collection back in time, so the curve shows price changes and not purchases. For the
 * same reason a card without a price on some day counts with its next known one.
 */
export function getValueHistory(db: DatabaseSync, collection?: number): ValueHistory {
  const days = listDays(db)
  const totals = days.map(() => 0)
  let cards = 0
  let unpriced = 0
  for (const { quantity, cents } of listOwnedPrices(db, collection, days)) {
    cards += quantity
    let price = cents.at(-1) ?? null
    if (price === null) {
      unpriced += quantity
      continue
    }
    for (let index = days.length - 1; index >= 0; index--) {
      price = cents[index] ?? price
      totals[index] = (totals[index] ?? 0) + price * quantity
    }
  }
  if (cards === unpriced) return { days: [], values: [], cards, unpriced }
  return { days: days.map(toDate), values: totals.map(toEuros), cards, unpriced }
}

export function getPriceMovers(db: DatabaseSync, search: MoversSearch): PriceMovers {
  const days = listDays(db)
  const to = days.pop()
  if (to === undefined || !days.length) return { from: null, to: null, gains: [], losses: [] }
  const distance = (day: number) => Math.abs(to - search.days - day)
  const from = days.reduce((best, day) => (distance(day) < distance(best) ? day : best))

  const movers = listOwnedPrices(db, search.collection, [from, to]).flatMap(({ cents: [before, now], ...owned }) => {
    if (!before || !now || before === now || Math.max(before, now) < search.min * 100) return []
    const change = now - before
    return { ...owned, before, now, change, percent: (change / before) * 100 }
  })
  const rank = search.by === 'percent' ? 'percent' : 'change'
  const cardById = db.prepare('SELECT * FROM cards WHERE id = ?')
  const top = (direction: 1 | -1): PriceMover[] =>
    movers
      .filter(({ change }) => change * direction > 0)
      .sort((a, b) => (b[rank] - a[rank]) * direction)
      .slice(0, search.limit)
      .map(({ cardId, finish, quantity, before, now, change, percent }) => ({
        card: toSummary(cardById.get(cardId) as CardRow),
        finish,
        quantity,
        before: toEuros(before),
        now: toEuros(now),
        change: toEuros(change),
        percent,
      }))
  return { from: toDate(from), to: toDate(to), gains: top(1), losses: top(-1) }
}
