import type { DeckNeed, DeckSummary } from '../../../shared/decks.ts'
import { formatCount, formatPrice } from '../../format.ts'

/** For example "12 fehlen für 45,10 €". */
export function describeMissing({ cards, price, withoutPrice }: DeckSummary['missing']): string {
  if (cards === 0) return 'Alle Karten da'
  const missing = cards === 1 ? '1 Karte fehlt' : `${formatCount(cards)} fehlen`
  return withoutPrice === cards ? missing : `${missing} für ${formatPrice(price)}`
}

/** For example "2 davon stecken in „Zoo“ und „Elfen“". */
export function describeBorrowed({ borrowed, otherDecks }: DeckNeed): string {
  const decks = otherDecks.map(({ name }) => `„${name}“`).join(' und ')
  return `${borrowed} davon ${borrowed === 1 ? 'steckt' : 'stecken'} in ${decks}`
}

/** Outside of the deck page the name of the deck tells where the card went. */
export function describeEdit(cardName: string, quantity: number, deckName?: string): string {
  const where = deckName ? ` zu „${deckName}“` : ''
  return `${Math.abs(quantity)}× ${cardName}${where} ${quantity > 0 ? 'hinzugefügt' : 'entfernt'}`
}
