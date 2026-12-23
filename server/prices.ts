import type { DatabaseSync } from 'node:sqlite'
import { setImmediate } from 'node:timers/promises'
import type { Finish } from '../shared/collections.ts'
import { getMeta, transaction } from './db.ts'
import { appendPrice, packPrices, toCents, toDay, unpackPrices } from './priceSeries.ts'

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
