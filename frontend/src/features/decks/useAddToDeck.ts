import { useEditDeck } from '../../api/decks.ts'
import { type CardNames, fullName } from '../../format.ts'
import type { Section } from '../../shared/decks.ts'
import { describeEdit } from './describe.ts'
import { COMMANDER_FOUND, useDeckUrl } from './useDeckSearch.ts'

/** Adds one copy to the deck whose page is open. After its commander, the search goes on with cards for the main deck. */
export function useAddToDeck(deckId: number, isFromSearch = false) {
  const { to, update } = useDeckUrl()
  const edit = useEditDeck(deckId, isFromSearch)
  return (card: CardNames & { id: string }, section: Section) => {
    edit.mutate({ changes: [{ cardId: card.id, section, quantity: 1 }], message: describeEdit(fullName(card), 1) })
    if (section === 'commander' && to === 'commander') update(COMMANDER_FOUND)
  }
}
