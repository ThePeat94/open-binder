import type { CardSummary } from '../api.ts'
import type { DeckCard } from '../decks.ts'

type Overrides = Partial<Omit<DeckCard, 'card'> & CardSummary>

/** A legal colorless artifact unless told otherwise. */
export function deckCard(name: string, overrides: Overrides = {}): DeckCard {
  const { section, quantity, manaValue, colorIdentity, hasPower, legality, legalInOtherPrinting, ...rest } = overrides
  const { printedAsUncommon, ...card } = rest
  return {
    section: section ?? 'main',
    quantity: quantity ?? 1,
    manaValue: manaValue ?? 1,
    colorIdentity: colorIdentity ?? [],
    hasPower: hasPower ?? false,
    legality: legality ?? 'legal',
    legalInOtherPrinting: legalInOtherPrinting ?? false,
    printedAsUncommon: printedAsUncommon ?? false,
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
