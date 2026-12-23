import type { CardSummary, Rarity } from '../shared/api.ts'
import { FINISHES, type Finish } from '../shared/collections.ts'
import { type CardRow, colorsFromMask } from './scryfall.ts'

/** The same price as in `toSummary`, for use in SQL. */
export const PRICE = 'coalesce(eur, eur_foil, eur_etched)'

/** Leaves out Summer Magic, which hardly anyone can buy and where some prices are placeholders of 2 cents. */
export const LOWEST_PRICE = `min(CASE WHEN set_code != 'sum' THEN ${PRICE} END)`

export function toSummary(row: CardRow): CardSummary {
  return {
    id: row.id,
    oracleId: row.oracle_id,
    name: row.name,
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
