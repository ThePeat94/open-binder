import type { DatabaseSync } from 'node:sqlite'
import { setMeta } from '../db.ts'
import { recordPrices } from '../prices.ts'
import type { ScryfallCard } from '../scryfall.ts'

type Prices = { eur?: number | null; eur_foil?: number | null }
export type CardPrice = [Pick<ScryfallCard, 'id'>, Prices]

/** Acts like the card update of that day. Cards that are left out keep their price. */
export async function recordDay(db: DatabaseSync, date: string, prices: CardPrice[] = []): Promise<void> {
  for (const [card, { eur = null, eur_foil = null }] of prices) {
    db.prepare('UPDATE cards SET eur = ?, eur_foil = ? WHERE id = ?').run(eur, eur_foil, card.id)
  }
  setMeta(db, 'cards_updated_at', `${date}T10:00:00Z`)
  await recordPrices(db)
}
