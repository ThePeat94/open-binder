import { useLocalStorage } from '@mantine/hooks'

/** Whether decks show which of their cards the collection has. A deck does not have to consist of them, so it starts off. */
export const useComparison = () =>
  useLocalStorage({ key: 'compare-decks', defaultValue: false, getInitialValueInEffect: false })
