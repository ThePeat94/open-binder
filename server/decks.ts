import type { DatabaseSync } from 'node:sqlite'
import { type CardSummary, COLORS, type Format } from '../shared/api.ts'
import { checkDeck, copyLimit } from '../shared/deckRules.ts'
import { deckStats } from '../shared/deckStats.ts'
import {
  type AddedCopies,
  type CardCopies,
  type Deck,
  type DeckCard,
  type DeckChange,
  type DeckDetail,
  type DeckPatch,
  type DeckSummary,
  type Legality,
  SECTIONS,
  type Section,
} from '../shared/decks.ts'
import { assertCoverExists, coverReader } from './cover.ts'
import { transaction } from './db.ts'
import { type CardFacts, cardFacts, deckNeeds, readDeckUses } from './deckNeeds.ts'
import { UserError } from './errors.ts'
import { type CardRow, colorsFromMask } from './scryfall.ts'
import { toSummary } from './summary.ts'

const deckNotFound = () => new UserError({ id: 'deckGone' }, 404)

const DECKS = `SELECT id, name, format, built, note, labels, pinned, archived, cover_card_id AS coverCardId,
  updated_at AS updatedAt FROM decks`
type DeckRow = Omit<Deck, 'built' | 'labels' | 'pinned' | 'archived'> & {
  built: number
  labels: string
  pinned: number
  archived: number
}
const toDeck = (row: DeckRow): Deck => ({
  ...row,
  built: row.built === 1,
  labels: JSON.parse(row.labels),
  pinned: row.pinned === 1,
  archived: row.archived === 1,
})

export function listDecks(db: DatabaseSync): DeckSummary[] {
  const decks = db.prepare(`${DECKS} ORDER BY updated_at DESC, id DESC`).all() as DeckRow[]
  const read = deckReader(db)
  return decks.map((deck) => {
    const { list: _list, needs: _needs, stats: _stats, ...summary } = read(toDeck(deck))
    return summary
  })
}

export function getDeck(db: DatabaseSync, id: number): DeckDetail {
  return deckReader(db)(findDeck(db, id))
}

/** Reads what several decks share only once. */
function deckReader(db: DatabaseSync): (deck: Deck) => DeckDetail {
  const factsOf = cardFacts(db)
  const uses = readDeckUses(db)
  const readCover = coverReader(db)
  return (deck) => {
    const list = readCards(db, deck, factsOf)
    const played = list.filter(({ section }) => section === 'commander' || section === 'main')
    const needs = deckNeeds(deck.id, list, factsOf, uses)
    const stats = deckStats(list)
    return {
      ...deck,
      cover: readCover(deck.coverCardId ?? faceOf(list)?.id),
      price: stats.price,
      cards: sum(played, ({ quantity }) => quantity),
      colors: COLORS.filter((color) => played.some(({ card }) => card.colors.includes(color))),
      commanders: list.filter(({ section }) => section === 'commander').map(({ card }) => card.name),
      problems: checkDeck(deck.format, list),
      missing: {
        cards: sum(needs, ({ missing }) => missing),
        withoutPrice: sum(needs, ({ missing, price }) => (price === null ? missing : 0)),
        price: sum(needs, ({ missing, price }) => missing * (price ?? 0)),
      },
      borrowed: sum(needs, ({ borrowed }) => borrowed),
      list,
      needs,
      stats,
    }
  }
}

/** The commander, otherwise the most valuable card, but a land only when there is nothing else. */
function faceOf(list: DeckCard[]): CardSummary | undefined {
  const isLand = ({ typeLine }: CardSummary) => typeLine.includes('Land')
  const isMain = (section: Section) => section === 'commander' || section === 'main'
  return list
    .toSorted(
      (a, b) =>
        Number(b.section === 'commander') - Number(a.section === 'commander') ||
        Number(isMain(b.section)) - Number(isMain(a.section)) ||
        Number(isLand(a.card)) - Number(isLand(b.card)) ||
        (b.card.price ?? 0) - (a.card.price ?? 0),
    )
    .at(0)?.card
}

const sum = <Item>(items: Item[], value: (item: Item) => number) =>
  items.reduce((total, item) => total + value(item), 0)

export function findDeck(db: DatabaseSync, id: number): Deck {
  const deck = db.prepare(`${DECKS} WHERE id = ?`).get(id) as DeckRow | undefined
  if (!deck) throw deckNotFound()
  return toDeck(deck)
}

function readCards(
  db: DatabaseSync,
  { id: deckId, format }: Deck,
  factsOf: (oracleId: string) => CardFacts,
): DeckCard[] {
  const rows = db
    .prepare(
      `SELECT cards.*, section, quantity FROM deck_cards JOIN cards ON cards.id = card_id WHERE deck_id = ?
       ORDER BY search_name, released_at, id`,
    )
    .all(deckId) as (CardRow & { section: Section; quantity: number })[]
  const uncommon = db.prepare(`SELECT 1 FROM cards WHERE oracle_id = ? AND rarity = 'uncommon'`)
  const summary = (row: CardRow) => {
    const { owned, price } = factsOf(row.oracle_id)
    const card = toSummary(row)
    return { ...card, owned, price: card.price ?? price }
  }
  return rows
    .map((row) => ({
      section: row.section,
      quantity: row.quantity,
      card: summary(row),
      manaValue: row.cmc,
      colorIdentity: colorsFromMask(row.color_identity),
      hasPower: row.power !== null,
      legality: format && legalityOf(row, format),
      legalInOtherPrinting: format === 'oldschool' && isLegalInAnyPrinting(db, row.oracle_id, format),
      printedAsUncommon: format === 'paupercommander' && uncommon.get(row.oracle_id) !== undefined,
    }))
    .sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section))
}

const legalityOf = (row: Pick<CardRow, 'legalities'>, format: Format) =>
  (JSON.parse(row.legalities) as Partial<Record<Format, Legality>>)[format] ?? 'not_legal'

function isLegalInAnyPrinting(db: DatabaseSync, oracleId: string, format: Format): boolean {
  const printing = db
    .prepare(`SELECT 1 FROM cards WHERE oracle_id = ? AND json_extract(legalities, ?) IN ('legal', 'restricted')`)
    .get(oracleId, `$.${format}`)
  return printing !== undefined
}

export function createDeck(db: DatabaseSync, { name, ...fields }: DeckPatch & Pick<Deck, 'name'>): Deck {
  const { lastInsertRowid } = db.prepare('INSERT INTO decks (name) VALUES (?)').run(name)
  return updateDeck(db, Number(lastInsertRowid), fields)
}

export function updateDeck(db: DatabaseSync, id: number, patch: DeckPatch): Deck {
  const { name, format, built, note, labels, pinned, archived, coverCardId } = { ...findDeck(db, id), ...patch }
  assertCoverExists(db, patch.coverCardId)
  db.prepare(
    `UPDATE decks SET name = ?, format = ?, built = ?, note = ?, labels = ?, pinned = ?, archived = ?, cover_card_id = ?
     WHERE id = ?`,
  ).run(name, format, Number(built), note, JSON.stringify(labels), Number(pinned), Number(archived), coverCardId, id)
  const isOnlyPutAway = Object.keys(patch).every((field) => field === 'pinned' || field === 'archived')
  if (!isOnlyPutAway) touch(db, id)
  return findDeck(db, id)
}

export function copyDeck(db: DatabaseSync, id: number, name: string): Deck {
  return transaction(db, () => {
    const { format, note, labels, coverCardId } = findDeck(db, id)
    const copy = createDeck(db, { name, format, note, labels, coverCardId })
    db.prepare(
      `INSERT INTO deck_cards (deck_id, section, card_id, quantity)
       SELECT ?, section, card_id, quantity FROM deck_cards WHERE deck_id = ?`,
    ).run(copy.id, id)
    return copy
  })
}

export function deleteDeck(db: DatabaseSync, id: number): void {
  const { changes } = db.prepare('DELETE FROM decks WHERE id = ?').run(id)
  if (changes === 0) throw deckNotFound()
}

export function changeDeck(db: DatabaseSync, id: number, changes: DeckChange[]): DeckDetail {
  transaction(db, () => {
    findDeck(db, id)
    applyChanges(db, id, changes)
  })
  return getDeck(db, id)
}

/** Adds to the main deck what the format still allows. All printings of a card count together, as in the rule checks. */
export function addCopies(db: DatabaseSync, id: number, copies: CardCopies): AddedCopies {
  return transaction(db, () => {
    const { format } = findDeck(db, id)
    const present = db
      .prepare(`SELECT card_id AS cardId, quantity FROM deck_cards WHERE deck_id = ? AND section != 'maybe'`)
      .all(id) as CardCopies
    const read = db.prepare(
      `SELECT oracle_id AS oracleId, type_line AS typeLine, oracle_text AS oracleText, legalities
       FROM cards WHERE id = ?`,
    )
    const readCard = ({ cardId, quantity }: CardCopies[number]) => {
      const card = read.get(cardId) as LimitedRow | undefined
      if (!card) throw new UserError({ id: 'unknownCard' }, 404)
      return { cardId, quantity, card, legality: format && legalityOf(card, format) }
    }
    const inDeck = Map.groupBy(present.map(readCard), ({ card }) => card.oracleId)
    const changes: DeckChange[] = []
    for (const [oracleId, printings] of Map.groupBy(copies.map(readCard), ({ card }) => card.oracleId)) {
      const others = inDeck.get(oracleId) ?? []
      let free = copyLimit(format, [...others, ...printings]) - sum(others, ({ quantity }) => quantity)
      for (const { cardId, quantity } of printings) {
        const added = Math.min(quantity, free)
        if (added <= 0) break
        changes.push({ cardId, section: 'main', quantity: added })
        free -= added
      }
    }
    if (changes.length) applyChanges(db, id, changes)
    const added = sum(changes, ({ quantity }) => quantity)
    return { added, leftOut: sum(copies, ({ quantity }) => quantity) - added, changes }
  })
}

type LimitedRow = { oracleId: string; typeLine: string; oracleText: string; legalities: string }

export function applyChanges(db: DatabaseSync, deckId: number, changes: DeckChange[]): void {
  const key = 'deck_id = ? AND section = ? AND card_id = ?'
  const read = db.prepare(`SELECT quantity FROM deck_cards WHERE ${key}`)
  const write = db.prepare(
    'INSERT OR REPLACE INTO deck_cards (deck_id, section, card_id, quantity) VALUES (?, ?, ?, ?)',
  )
  const remove = db.prepare(`DELETE FROM deck_cards WHERE ${key}`)
  const cardName = db.prepare('SELECT name FROM cards WHERE id = ?')
  for (const { cardId, section, quantity } of changes) {
    const card = cardName.get(cardId) as { name: string } | undefined
    if (!card) throw new UserError({ id: 'unknownCard' }, 404)
    const current = (read.get(deckId, section, cardId) as { quantity: number } | undefined)?.quantity ?? 0
    const next = current + quantity
    if (next < 0) throw new UserError({ id: 'notEnoughInDeck', card: card.name }, 409)
    if (next === 0) remove.run(deckId, section, cardId)
    else write.run(deckId, section, cardId, next)
  }
  touch(db, deckId)
}

function touch(db: DatabaseSync, id: number): void {
  db.prepare(`UPDATE decks SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ') WHERE id = ?`).run(id)
}
