import type { DatabaseSync } from 'node:sqlite'
import type { z } from 'zod'
import { COLORS, type Format } from '../shared/api.ts'
import { checkDeck } from '../shared/deckRules.ts'
import { deckStats } from '../shared/deckStats.ts'
import {
  type Deck,
  type DeckCard,
  type DeckChange,
  type DeckDetail,
  type DeckPatch,
  type DeckSummary,
  type Legality,
  type newDeckSchema,
  SECTIONS,
  type Section,
} from '../shared/decks.ts'
import { transaction } from './db.ts'
import { UserError } from './errors.ts'
import { type CardRow, colorsFromMask } from './scryfall.ts'
import { toSummary } from './summary.ts'

const deckNotFound = () => new UserError('Dieses Deck gibt es nicht mehr.', 404)

export function listDecks(db: DatabaseSync): DeckSummary[] {
  const decks = db.prepare('SELECT id FROM decks ORDER BY updated_at DESC, id DESC').all() as { id: number }[]
  return decks.map(({ id }) => {
    const { list: _list, stats: _stats, ...summary } = getDeck(db, id)
    return summary
  })
}

export function getDeck(db: DatabaseSync, id: number): DeckDetail {
  const deck = findDeck(db, id)
  const list = readCards(db, deck)
  const played = list.filter(({ section }) => section === 'commander' || section === 'main')
  return {
    ...deck,
    cards: played.reduce((sum, { quantity }) => sum + quantity, 0),
    colors: COLORS.filter((color) => played.some(({ card }) => card.colors.includes(color))),
    problems: checkDeck(deck.format, list),
    list,
    stats: deckStats(list),
  }
}

export function findDeck(db: DatabaseSync, id: number): Deck {
  const deck = db.prepare('SELECT id, name, format, updated_at AS updatedAt FROM decks WHERE id = ?').get(id)
  if (!deck) throw deckNotFound()
  return deck as Deck
}

function readCards(db: DatabaseSync, { id: deckId, format }: Deck): DeckCard[] {
  const rows = db
    .prepare(
      `SELECT cards.*, section, quantity FROM deck_cards JOIN cards ON cards.id = card_id WHERE deck_id = ?
       ORDER BY search_name, released_at, id`,
    )
    .all(deckId) as (CardRow & { section: Section; quantity: number })[]
  const owned = db.prepare('SELECT quantity FROM owned_cards WHERE oracle_id = ?')
  const uncommon = db.prepare(`SELECT 1 FROM cards WHERE oracle_id = ? AND rarity = 'uncommon'`)
  return rows
    .map((row) => ({
      section: row.section,
      quantity: row.quantity,
      card: {
        ...toSummary(row),
        owned: (owned.get(row.oracle_id) as { quantity: number } | undefined)?.quantity ?? 0,
      },
      manaValue: row.cmc,
      colorIdentity: colorsFromMask(row.color_identity),
      hasPower: row.power !== null,
      legality: format && legalityOf(row, format),
      legalInOtherPrinting: format === 'oldschool' && isLegalInAnyPrinting(db, row.oracle_id, format),
      printedAsUncommon: format === 'paupercommander' && uncommon.get(row.oracle_id) !== undefined,
    }))
    .sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section))
}

const legalityOf = (row: CardRow, format: Format) =>
  (JSON.parse(row.legalities) as Partial<Record<Format, Legality>>)[format] ?? 'not_legal'

function isLegalInAnyPrinting(db: DatabaseSync, oracleId: string, format: Format): boolean {
  const printing = db
    .prepare(`SELECT 1 FROM cards WHERE oracle_id = ? AND json_extract(legalities, ?) IN ('legal', 'restricted')`)
    .get(oracleId, `$.${format}`)
  return printing !== undefined
}

export function createDeck(db: DatabaseSync, { name, format }: z.output<typeof newDeckSchema>): Deck {
  const { lastInsertRowid } = db.prepare('INSERT INTO decks (name, format) VALUES (?, ?)').run(name, format)
  return findDeck(db, Number(lastInsertRowid))
}

export function updateDeck(db: DatabaseSync, id: number, patch: DeckPatch): Deck {
  const { name, format } = { ...findDeck(db, id), ...patch }
  db.prepare('UPDATE decks SET name = ?, format = ? WHERE id = ?').run(name, format, id)
  touch(db, id)
  return findDeck(db, id)
}

export function copyDeck(db: DatabaseSync, id: number): Deck {
  return transaction(db, () => {
    const original = findDeck(db, id)
    const copy = createDeck(db, { name: `${original.name} (Kopie)`, format: original.format })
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
    if (!card) throw new UserError('Diese Karte gibt es nicht.', 404)
    const current = (read.get(deckId, section, cardId) as { quantity: number } | undefined)?.quantity ?? 0
    const next = current + quantity
    if (next < 0) throw new UserError(`„${card.name}“ ist nicht mehr so oft im Deck.`, 409)
    if (next === 0) remove.run(deckId, section, cardId)
    else write.run(deckId, section, cardId, next)
  }
  touch(db, deckId)
}

function touch(db: DatabaseSync, id: number): void {
  db.prepare(`UPDATE decks SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ') WHERE id = ?`).run(id)
}
