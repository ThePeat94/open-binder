import type { CardSummary, Rarity } from '../shared/api.ts'
import { FINISHES, type Finish } from '../shared/collections.ts'
import { type CardRow, colorsFromMask } from './scryfall.ts'

/** The same price as in `toSummary`, for use in SQL. */
export const PRICE = 'coalesce(eur, eur_foil, eur_etched)'

/** Leaves out Summer Magic, which hardly anyone can buy and where some prices are placeholders of 2 cents. */
const REAL_PRICE = `CASE WHEN set_code != 'sum' THEN ${PRICE} END`

export const LOWEST_PRICE = `min(${REAL_PRICE})`

/**
 * The printing with the highest value is the one for a deck when nobody asked for a certain one: with a price, not only
 * in foil, regular and cheap. Up to 50 cents the newest one is better than the cheapest. Ends with the ID of the printing.
 */
export const FOR_DECKS = `(${REAL_PRICE} IS NOT NULL) || substr(preference, 1, 2) || (eur IS NOT NULL) ||
  (set_code != 'sld' AND substr(preference, 3, 1) = '1') ||
  printf('%08d', 99999999 - 100 * max(coalesce(${REAL_PRICE}, 0), 0.5)) || substr(preference, 4)`

export function toSummary(row: CardRow): CardSummary {
  return {
    id: row.id,
    oracleId: row.oracle_id,
    name: row.name,
    flavorName: row.flavor_name,
    manaCost: row.mana_cost,
    typeLine: row.type_line,
    oracleText: row.oracle_text,
    rarity: row.rarity as Rarity,
    setCode: row.set_code,
    setName: row.set_name,
    collectorNumber: row.collector_number,
    colors: colorsFromMask(row.colors),
    finishes: toFinishes(row.finishes),
    image: row.image_grid,
    price: row.eur ?? row.eur_foil ?? row.eur_etched,
    printings: 1,
    owned: 0,
  }
}

export const toFinishes = (value: string): Finish[] => FINISHES.filter((finish) => value.split(',').includes(finish))
