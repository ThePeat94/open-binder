import type { DeckNeed, DeckSummary } from '../../../shared/decks.ts'
import { formatPrice } from '../../format.ts'
import { t } from './messages.ts'

/** For example "12 missing for €45.10". */
export function describeMissing({ cards, price, withoutPrice }: DeckSummary['missing']): string {
  if (cards === 0) return t.allThere
  return withoutPrice === cards ? t.missing(cards) : t.missingFor(cards, formatPrice(price))
}

/** For example "2 of them are in “Zoo” and “Elves”". */
export const describeBorrowed = ({ borrowed, otherDecks }: DeckNeed): string =>
  t.borrowed(
    borrowed,
    otherDecks.map(({ name }) => name),
  )

/** Outside of the deck page the name of the deck tells where the card went. */
export function describeEdit(cardName: string, quantity: number, deckName?: string): string {
  if (quantity < 0) return t.removed(-quantity, cardName)
  return deckName ? t.addedTo(quantity, cardName, deckName) : t.added(quantity, cardName)
}
