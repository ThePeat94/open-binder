import type { View } from '../../components/ViewToggle.tsx'
import { useStored } from '../../useStored.ts'
import type { Grouping } from './groupDeck.ts'

/** How the cards of a deck are shown. The device keeps it for all decks. */
export function useDeckLayout() {
  const [grouping, setGrouping] = useStored<Grouping>('deck-grouping', 'type')
  const [view, setView] = useStored<View>('deck-view', 'table')
  return { grouping, setGrouping, view, setView }
}
