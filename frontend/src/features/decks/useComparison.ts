import { useStored } from '../../useStored.ts'

/** Whether decks show which of their cards the collection has. A deck does not have to consist of them, so it starts off. */
export const useComparison = () => useStored('compare-decks', false)
