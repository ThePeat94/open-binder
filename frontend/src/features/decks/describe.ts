import { CARD_TYPE_LABEL, COLOR_LABEL, formatPrice, MANA_LABEL } from '../../format.ts'
import type { DeckNeed, DeckSummary } from '../../shared/decks.ts'
import { t } from './messages.ts'

/** Names for all groups that a deck can be split into. */
export const GROUP_LABEL: Record<string, string> = {
  ...CARD_TYPE_LABEL,
  ...COLOR_LABEL,
  ...Object.fromEntries(['0', '1', '2', '3', '4', '5', '6'].map((value) => [value, t.manaValue(value)])),
  7: t.manaValue('7+'),
  multicolored: t.multicolored,
  colorless: MANA_LABEL.C,
}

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
