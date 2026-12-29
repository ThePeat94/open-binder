import type { DeckCard } from '../decks.ts'
import { deckCard } from './deckCards.ts'

/** The cards of shared/examples only name what differs from a plain card. */
export const exampleDeck = (cards: { name: string }[]): DeckCard[] =>
  cards.map(({ name, ...overrides }) => deckCard(name, overrides))
