import { useLocalStorage } from '@mantine/hooks'
import type { View } from '../../components/ViewToggle.tsx'
import type { Grouping } from './groupDeck.ts'

/** How the cards of a deck are shown. The device keeps it for all decks. */
export function useDeckLayout() {
  const [grouping, setGrouping] = useLocalStorage<Grouping>({
    key: 'deck-grouping',
    defaultValue: 'type',
    getInitialValueInEffect: false,
  })
  const [view, setView] = useLocalStorage<View>({
    key: 'deck-view',
    defaultValue: 'table',
    getInitialValueInEffect: false,
  })
  return { grouping, setGrouping, view, setView }
}
