import type { DeckCard, DeckDetail } from '../../../shared/decks.ts'
import { useEditDeck } from '../../api/decks.ts'
import { fullName } from '../../format.ts'
import { describeEdit } from './describe.ts'
import { useComparison } from './useComparison.ts'

/** What the list and the piles need to show and change one card of a deck. */
export function useDeckEntry(deck: DeckDetail, { card, section, quantity }: DeckCard) {
  const edit = useEditDeck(deck.id)
  const [isCompared] = useComparison()
  const isNeeded = isCompared && section !== 'maybe'
  return {
    /** Only when decks are compared with the collection. */
    need: isNeeded ? deck.needs.find(({ oracleId }) => oracleId === card.oracleId) : undefined,
    problems: deck.problems.filter(({ oracleId }) => oracleId === card.oracleId),
    setQuantity: (next: number) => {
      const change = { cardId: card.id, section, quantity: next - quantity }
      edit.mutate({ changes: [change], message: describeEdit(fullName(card), change.quantity) })
    },
  }
}
