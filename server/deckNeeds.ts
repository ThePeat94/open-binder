import type { DatabaseSync } from 'node:sqlite'
import type { CardDeck, DeckCard, DeckNeed } from '../shared/decks.ts'
import { LOWEST_PRICE } from './summary.ts'

export type CardFacts = { owned: number; price: number | null }

/** Looks up copies in all collections and the lowest price of any printing, once per card. */
export function cardFacts(db: DatabaseSync): (oracleId: string) => CardFacts {
  const known = new Map<string, CardFacts>()
  const read = db.prepare(
    `SELECT coalesce(sum((SELECT sum(quantity) FROM entries WHERE card_id = cards.id)), 0) AS owned,
            ${LOWEST_PRICE} FILTER (WHERE is_extra = 0) AS price
     FROM cards WHERE oracle_id = ?`,
  )
  return (oracleId) => {
    const facts = known.get(oracleId) ?? (read.get(oracleId) as CardFacts)
    known.set(oracleId, facts)
    return facts
  }
}

type DeckUse = { oracleId: string; id: number; name: string; quantity: number }

/** Only built decks use their cards. */
export function readDeckUses(db: DatabaseSync): Map<string, DeckUse[]> {
  const uses = db
    .prepare(
      `SELECT cards.oracle_id AS oracleId, decks.id, decks.name, sum(quantity) AS quantity
       FROM deck_cards JOIN cards ON cards.id = card_id JOIN decks ON decks.id = deck_id
       WHERE built AND section != 'maybe'
       GROUP BY cards.oracle_id, decks.id ORDER BY decks.name, decks.id`,
    )
    .all() as DeckUse[]
  return Map.groupBy(uses, ({ oracleId }) => oracleId)
}

export function deckNeeds(
  deckId: number,
  list: DeckCard[],
  factsOf: (oracleId: string) => CardFacts,
  uses: Map<string, DeckUse[]>,
): DeckNeed[] {
  const byCard = Map.groupBy(
    list.filter(({ section }) => section !== 'maybe'),
    ({ card }) => card.oracleId,
  )
  return [...byCard].map(([oracleId, copies]) => {
    const { name = '', typeLine = '' } = copies[0]?.card ?? {}
    const isBasic = typeLine.startsWith('Basic Land — ')
    const { owned, price } = factsOf(oracleId)
    const needed = copies.reduce((sum, { quantity }) => sum + quantity, 0)
    const otherDecks = (uses.get(oracleId) ?? [])
      .filter(({ id }) => id !== deckId)
      .map(({ id, name, quantity }) => ({ id, name, quantity }))
    const free = Math.max(0, owned - otherDecks.reduce((sum, { quantity }) => sum + quantity, 0))
    return {
      oracleId,
      name,
      needed,
      owned,
      missing: isBasic ? 0 : Math.max(0, needed - owned),
      borrowed: isBasic ? 0 : Math.max(0, Math.min(needed, owned) - free),
      otherDecks,
      price,
    }
  })
}

export function listCardDecks(db: DatabaseSync, oracleId: string): CardDeck[] {
  const decks = db
    .prepare(
      `SELECT decks.id, decks.name, built, section, sum(quantity) AS quantity
       FROM cards JOIN deck_cards ON card_id = cards.id JOIN decks ON decks.id = deck_id
       WHERE oracle_id = ?
       GROUP BY decks.id, section ORDER BY decks.name, decks.id, section`,
    )
    .all(oracleId) as (Omit<CardDeck, 'built'> & { built: number })[]
  return decks.map((deck) => ({ ...deck, built: deck.built === 1 }))
}
