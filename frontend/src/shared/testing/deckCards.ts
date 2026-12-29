import type { CardSummary } from '../api.ts'
import type { DeckCard } from '../decks.ts'

type Overrides = Partial<Omit<DeckCard, 'card'> & CardSummary>

/** A colorless artifact unless told otherwise. */
export function deckCard(name: string, overrides: Overrides = {}): DeckCard {
  const { section = 'main', quantity = 1, manaValue = 1, colorIdentity = [], ...card } = overrides
  return {
    section,
    quantity,
    manaValue,
    colorIdentity,
    card: {
      id: `id-${name}`,
      oracleId: `oracle-${name}`,
      name,
      flavorName: null,
      manaCost: '{1}',
      typeLine: 'Artifact',
      oracleText: '',
      rarity: 'common',
      setCode: 'tst',
      setName: 'Test Set',
      collectorNumber: '1',
      finishes: ['nonfoil'],
      colors: [],
      image: null,
      price: null,
      printings: 1,
      owned: 0,
      ...card,
    },
  }
}
