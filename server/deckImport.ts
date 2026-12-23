import type { DatabaseSync } from 'node:sqlite'
import type { z } from 'zod'
import type { Deck, DeckChange, DeckImportResult, deckImportSchema, newDeckSchema } from '../shared/decks.ts'
import { type DeckLine, parseDeckText } from '../shared/deckText.ts'
import { createCardFinder } from './cardFinder.ts'
import { transaction } from './db.ts'
import { applyChanges, createDeck, findDeck } from './decks.ts'
import { UserError } from './errors.ts'

const DEFAULT_NAME = 'Neues Deck'
const MAX_NAME = 80

export function createDeckFromText(
  db: DatabaseSync,
  { name, format, built, text }: z.output<typeof newDeckSchema>,
): Deck & DeckImportResult {
  const list = parseDeckText(text)
  return transaction(db, () => {
    const deck = createDeck(db, { name: name ?? (list.name?.slice(0, MAX_NAME) || DEFAULT_NAME), format, built })
    const result = applyLines(db, deck, list.lines)
    if (text.trim()) assertFoundCards(result)
    return { ...deck, ...result }
  })
}

export function importDeckText(
  db: DatabaseSync,
  id: number,
  { text, replace }: z.output<typeof deckImportSchema>,
): DeckImportResult {
  const { lines } = parseDeckText(text)
  return transaction(db, () => {
    const deck = findDeck(db, id)
    const result = applyLines(db, deck, lines, replace ? removeAll(db, id) : [])
    if (replace) assertFoundCards(result)
    return result
  })
}

/** Thrown inside the transaction, so a wrong paste neither creates an empty deck nor clears a full one. */
function assertFoundCards({ added }: DeckImportResult): void {
  if (added === 0) throw new UserError('In diesem Text steht keine bekannte Karte.')
}

const removeAll = (db: DatabaseSync, id: number) =>
  db
    .prepare('SELECT card_id AS cardId, section, -quantity AS quantity FROM deck_cards WHERE deck_id = ?')
    .all(id) as DeckChange[]

function applyLines(db: DatabaseSync, deck: Deck, lines: DeckLine[], removals: DeckChange[] = []): DeckImportResult {
  const finder = createCardFinder(db, deck.format)
  const changes = [...removals]
  const result: DeckImportResult = { added: 0, problems: [], changes }
  for (const { line, text, section, quantity, name, fullName, setCode, collectorNumber } of lines) {
    if (quantity === 0) {
      result.problems.push({ line, text, message: 'Die Anzahl ist 0.', added: false, suggestion: null })
      continue
    }
    const card = finder.find({ name, fullName, set: setCode, number: collectorNumber })
    if (card) {
      changes.push({ cardId: card.id, section, quantity })
      result.added += quantity
      if (card.differs) {
        const wantedPrinting = [setCode?.toUpperCase(), collectorNumber].filter(Boolean).join(' ')
        const message =
          card.differs === 'name'
            ? `Name unbekannt, nach Set und Nummer ist es „${card.name}“.`
            : `Druck ${wantedPrinting} nicht gefunden, einen anderen gewählt.`
        result.problems.push({ line, text, message, added: true, suggestion: null })
      }
      continue
    }
    const similar = finder.suggest(name)
    result.problems.push({
      line,
      text,
      message: 'Unbekannte Karte.',
      added: false,
      suggestion: similar && { cardId: similar.id, section, quantity, name: similar.name },
    })
  }
  applyChanges(db, deck.id, changes)
  return result
}
