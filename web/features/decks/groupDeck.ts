import { mainType } from '../../../shared/deckStats.ts'
import { CARD_TYPES, type CardType, type DeckCard, SECTIONS, type Section } from '../../../shared/decks.ts'

export type DeckGroup = { type: CardType | null; quantity: number; cards: DeckCard[] }
export type DeckSection = { section: Section; quantity: number; groups: DeckGroup[] }

/** Only the main deck is split by card type, the other sections are short. */
export function groupDeck(list: DeckCard[]): DeckSection[] {
  return SECTIONS.flatMap((section) => {
    const cards = list.filter((card) => card.section === section)
    if (!cards.length) return []
    const types = section === 'main' ? CARD_TYPES : [null]
    const groups = types.flatMap((type) => {
      const members = type ? cards.filter(({ card }) => mainType(card.typeLine) === type) : cards
      return members.length ? [{ type, quantity: count(members), cards: members }] : []
    })
    return [{ section, quantity: count(cards), groups }]
  })
}

/** The order in which the cards are shown. */
export const shownCardIds = (list: DeckCard[]) =>
  groupDeck(list).flatMap(({ groups }) => groups.flatMap(({ cards }) => cards.map(({ card }) => card.id)))

const count = (cards: DeckCard[]) => cards.reduce((sum, { quantity }) => sum + quantity, 0)
