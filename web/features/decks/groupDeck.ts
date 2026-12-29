import { COLORS } from '../../../shared/api.ts'
import { mainType } from '../../../shared/deckStats.ts'
import { CARD_TYPES, type DeckCard, SECTIONS, type Section } from '../../../shared/decks.ts'

export const GROUPINGS = ['type', 'manaValue', 'color'] as const
export type Grouping = (typeof GROUPINGS)[number]

/** `key` is null for a section that is not split. */
export type DeckGroup = { key: string | null; quantity: number; cards: DeckCard[] }
export type DeckSection = { section: Section; quantity: number; groups: DeckGroup[] }

const HIGH_MANA_VALUE = 7

/** The keys of the groups in the order in which they are shown. */
const KEYS: Record<Grouping, readonly string[]> = {
  type: CARD_TYPES,
  manaValue: [...Array(HIGH_MANA_VALUE + 1).keys()].map(String).concat('land'),
  color: [...COLORS, 'multicolored', 'colorless', 'land'],
}

function keyOf({ card, manaValue }: DeckCard, grouping: Grouping): string {
  const type = mainType(card.typeLine)
  if (grouping === 'type' || type === 'land') return type
  if (grouping === 'manaValue') return String(Math.min(Math.floor(manaValue), HIGH_MANA_VALUE))
  return card.colors.length > 1 ? 'multicolored' : (card.colors[0] ?? 'colorless')
}

/** Only the main deck is split, the other sections are short. */
export function groupDeck(list: DeckCard[], grouping: Grouping): DeckSection[] {
  return SECTIONS.flatMap((section): DeckSection[] => {
    const cards = list.filter((card) => card.section === section)
    if (!cards.length) return []
    if (section !== 'main') return [{ section, quantity: count(cards), groups: [groupOf(null, cards)] }]
    const byKey = Map.groupBy(cards, (card) => keyOf(card, grouping))
    const groups = KEYS[grouping].flatMap((key) => {
      const members = byKey.get(key)
      return members ? [groupOf(key, members)] : []
    })
    return [{ section, quantity: count(cards), groups }]
  })
}

/** The order in which the cards are shown. */
export const shownCardIds = (list: DeckCard[], grouping: Grouping) =>
  groupDeck(list, grouping).flatMap(({ groups }) => groups.flatMap(({ cards }) => cards.map(({ card }) => card.id)))

const groupOf = (key: string | null, cards: DeckCard[]): DeckGroup => ({ key, quantity: count(cards), cards })
const count = (cards: DeckCard[]) => cards.reduce((sum, { quantity }) => sum + quantity, 0)
