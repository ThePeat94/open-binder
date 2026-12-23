import type { DatabaseSync } from 'node:sqlite'
import type { CardDetail, CardPage, CardSearch, Printing, Rarity, SetInfo, Sort } from '../shared/api.ts'
import { toCondition } from './conditions.ts'
import { type CardRow, colorsFromMask } from './scryfall.ts'

const PRICE = 'coalesce(eur, eur_foil, eur_etched)'
const SORT_COLUMN: Record<Sort, string> = {
  name: 'search_name',
  cmc: 'cmc',
  price: 'price',
  released: 'released_at',
}

export function searchCards(db: DatabaseSync, search: CardSearch): CardPage {
  const { sql, params } = toCondition(search.q)
  const order = `${SORT_COLUMN[search.sort]} ${search.desc ? 'DESC' : 'ASC'} NULLS LAST, search_name, released_at DESC, id`
  const matches = db
    .prepare(
      `WITH matches AS (
         SELECT substr(max(preference), -36) AS id, min(search_name) AS search_name, min(cmc) AS cmc,
                min(${PRICE}) AS price, max(released_at) AS released_at, count(*) AS printings
         FROM cards
         WHERE ${sql}
         GROUP BY ${search.prints ? 'id' : 'oracle_id'}
       )
       SELECT id, price, printings, count(*) OVER () AS total
       FROM matches
       ORDER BY ${order}
       LIMIT ? OFFSET ?`,
    )
    .all(...params, search.limit, search.offset) as {
    id: string
    price: number | null
    printings: number
    total: number
  }[]

  const byId = db.prepare('SELECT * FROM cards WHERE id = ?')
  return {
    total: matches[0]?.total ?? 0,
    cards: matches.map(({ id, price, printings }) => {
      const row = byId.get(id) as CardRow
      return {
        id,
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
        image: row.image_grid,
        price,
        printings,
      }
    }),
  }
}

export function getCard(db: DatabaseSync, id: string): CardDetail | null {
  const row = db.prepare('SELECT * FROM cards WHERE id = ?').get(id) as CardRow | undefined
  if (!row) return null
  const printings = db
    .prepare('SELECT * FROM cards WHERE oracle_id = ? ORDER BY released_at DESC, set_code, collector_number')
    .all(row.oracle_id) as CardRow[]
  return {
    ...toPrinting(row),
    oracleId: row.oracle_id,
    name: row.name,
    manaCost: row.mana_cost,
    typeLine: row.type_line,
    oracleText: row.oracle_text,
    colors: colorsFromMask(row.colors),
    power: row.power,
    toughness: row.toughness,
    loyalty: row.loyalty,
    artist: row.artist,
    legalities: JSON.parse(row.legalities) as Record<string, string>,
    images: [row.image_front, row.image_back].filter((image) => image !== null),
    scryfallUrl: row.scryfall_url,
    cardmarketUrl: row.cardmarket_url,
    printings: printings.map(toPrinting),
  }
}

function toPrinting(row: CardRow): Printing {
  return {
    id: row.id,
    setCode: row.set_code,
    setName: row.set_name,
    collectorNumber: row.collector_number,
    releasedAt: row.released_at,
    rarity: row.rarity as Rarity,
    finishes: row.finishes.split(',').filter(Boolean),
    eur: row.eur,
    eurFoil: row.eur_foil,
    eurEtched: row.eur_etched,
  }
}

export function listSets(db: DatabaseSync): SetInfo[] {
  return db
    .prepare(
      `SELECT set_code AS code, set_name AS name, min(released_at) AS releasedAt, count(*) AS cards
       FROM cards GROUP BY set_code ORDER BY releasedAt DESC, name`,
    )
    .all() as SetInfo[]
}
