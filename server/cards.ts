import type { DatabaseSync } from 'node:sqlite'
import type { CardDetail, CardPage, CardSearch, Printing, Rarity, SetInfo, Sort } from '../shared/api.ts'
import { listCardEntries } from './collections.ts'
import { toCondition } from './conditions.ts'
import { coverReader } from './cover.ts'
import { listCardDecks } from './deckNeeds.ts'
import { NUMBER, numberOrder } from './numberOrder.ts'
import { type CardRow, colorsFromMask } from './scryfall.ts'
import { FOR_DECKS, PRICE, toFinishes, toSummary } from './summary.ts'
import { listCardTags } from './tags.ts'

const SORT_COLUMN: Record<Exclude<Sort, 'number'>, string> = {
  name: 'search_name',
  cmc: 'cmc',
  price: 'price',
  released: 'released_at',
}

/** Summer Magic comes last, since hardly anyone has it and some of its prices are placeholders of 2 cents. */
const NOT_SUMMER_MAGIC = `(set_code != 'sum')`

/** From the newest set the lowest number, because special versions come after the regular ones. */
const SHOWN_FIRST = `${NOT_SUMMER_MAGIC} || substr(preference, 1, 2) || (instr(finishes, 'nonfoil') > 0) ||
  (${PRICE} IS NOT NULL) || substr(preference, 3, 1) || set_day || printf('%06d', 999999 - ${NUMBER}) || id`

const FOR_DECK_FIRST = `(id IN (SELECT card_id FROM deck_cards WHERE deck_id = ?)) || ${NOT_SUMMER_MAGIC} || ${FOR_DECKS}`

export function searchCards(db: DatabaseSync, search: CardSearch): CardPage {
  const { sql, params } = toCondition(search.q, search.prints)
  const [first, firstParams] = search.prints
    ? ['id', []]
    : search.deck
      ? [FOR_DECK_FIRST, [search.deck]]
      : [SHOWN_FIRST, []]
  const order =
    search.sort === 'number'
      ? numberOrder(search.desc)
      : `${SORT_COLUMN[search.sort]} ${search.desc ? 'DESC' : 'ASC'} NULLS LAST, search_name, released_at DESC`
  // With a single max() in the query, SQLite takes all other columns from the printing it belongs to.
  const matches = db
    .prepare(
      `WITH matches AS (
         SELECT max(${first}), id, search_name, cmc, ${PRICE} AS price, released_at, count(*) AS printings
         FROM cards ${search.prints ? '' : 'LEFT JOIN set_days USING (set_code)'}
         WHERE ${sql}
         GROUP BY ${search.prints ? 'id' : 'oracle_id'}
       )
       SELECT id, printings, count(*) OVER () AS total
       FROM matches ${search.sort === 'number' ? 'JOIN cards USING (id) LEFT JOIN set_days USING (set_code)' : ''}
       ORDER BY ${order}, id
       LIMIT ? OFFSET ?`,
    )
    .all(...firstParams, ...params, search.limit, search.offset) as { id: string; printings: number; total: number }[]

  const byId = db.prepare('SELECT * FROM cards WHERE id = ?')
  const ownedCopies = db.prepare(
    `SELECT coalesce(sum(quantity), 0) AS owned FROM entries JOIN cards ON cards.id = card_id
     WHERE ${search.prints ? 'card_id' : 'oracle_id'} = ?`,
  )
  return {
    total: matches[0]?.total ?? 0,
    cards: matches.map(({ id, printings }) => {
      const card = toSummary(byId.get(id) as CardRow)
      const { owned } = ownedCopies.get(search.prints ? id : card.oracleId) as { owned: number }
      return { ...card, printings, owned }
    }),
  }
}

export function getCard(db: DatabaseSync, id: string): CardDetail | null {
  const row = db.prepare('SELECT * FROM cards WHERE id = ?').get(id) as CardRow | undefined
  if (!row) return null
  const rows = db
    .prepare('SELECT * FROM cards WHERE oracle_id = ? ORDER BY released_at DESC, set_code, collector_number')
    .all(row.oracle_id) as CardRow[]
  const entries = listCardEntries(db, row.oracle_id)
  const printings = rows.map((printing) =>
    toPrinting(
      printing,
      entries.filter((entry) => entry.cardId === printing.id).reduce((sum, entry) => sum + entry.quantity, 0),
    ),
  )
  return {
    ...(printings.find((printing) => printing.id === id) as Printing),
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
    printings,
    tags: listCardTags(db, row.oracle_id),
    entries,
    decks: listCardDecks(db, row.oracle_id),
  }
}

function toPrinting(row: CardRow, owned: number): Printing {
  return {
    id: row.id,
    flavorName: row.flavor_name,
    setCode: row.set_code,
    setName: row.set_name,
    collectorNumber: row.collector_number,
    releasedAt: row.released_at,
    rarity: row.rarity as Rarity,
    finishes: toFinishes(row.finishes),
    eur: row.eur,
    eurFoil: row.eur_foil,
    eurEtched: row.eur_etched,
    owned,
  }
}

/** Sets of the same release stand together, the main set first and then the largest. */
export function listSets(db: DatabaseSync): SetInfo[] {
  const covers = db
    .prepare(
      `SELECT code, id FROM (
         SELECT set_code AS code, id, row_number() OVER (PARTITION BY set_code ORDER BY ${PRICE} DESC NULLS LAST, id) AS place
         FROM owned_prints JOIN cards ON cards.id = card_id
       ) WHERE place = 1`,
    )
    .all() as { code: string; id: string }[]
  const coverIds = new Map(covers.map(({ code, id }) => [code, id]))
  const readCover = coverReader(db)
  const sets = db
    .prepare(
      `WITH printed AS (
         SELECT set_code AS code, set_name AS name, min(released_at) AS releasedAt, count(*) AS cards,
                count(owned_prints.card_id) AS owned
         FROM cards LEFT JOIN owned_prints ON owned_prints.card_id = cards.id
         GROUP BY set_code
       )
       SELECT printed.*, coalesce(releases.code, printed.code) AS releaseCode,
              coalesce(releases.name, printed.name) AS releaseName,
              coalesce(releases.released_at, printed.releasedAt) AS releaseDay
       FROM printed LEFT JOIN sets USING (code) LEFT JOIN sets AS releases ON releases.code = sets.release_code
       ORDER BY releaseDay DESC, releaseName, releaseCode, printed.code != releaseCode, cards DESC, printed.code`,
    )
    .all() as (Omit<SetInfo, 'cover' | 'release'> & { releaseCode: string; releaseName: string; releaseDay: string })[]
  return sets.map(({ releaseCode, releaseName, releaseDay, ...set }) => ({
    ...set,
    release: { code: releaseCode, name: releaseName, releasedAt: releaseDay },
    cover: readCover(coverIds.get(set.code)),
  }))
}
