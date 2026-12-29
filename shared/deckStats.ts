import { COLORS } from './api.ts'
import { CARD_TYPES, type CardType, type DeckCard, type DeckStats, MANA, type Mana } from './decks.ts'

const CURVE_END = 7
/** A card with several types is listed under the first of these. */
export const TYPE_PRIORITY: CardType[] = [
  'land',
  'creature',
  'planeswalker',
  'battle',
  'instant',
  'sorcery',
  'artifact',
  'enchantment',
]
const BASIC_LAND: Record<string, Mana> = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' }

export function deckStats(list: DeckCard[]): DeckStats {
  const played = list.filter(({ section }) => section === 'commander' || section === 'main')
  const spells = played.filter((card) => mainType(card.card.typeLine) !== 'land')
  const stats: DeckStats = {
    curve: Array.from({ length: CURVE_END + 1 }, () => 0),
    averageManaValue: null,
    symbols: record(MANA, () => 0),
    sources: record(MANA, () => ({ lands: 0, others: 0 })),
    types: record(CARD_TYPES, () => 0),
    price: 0,
    withoutPrice: 0,
  }

  let manaValues = 0
  for (const { quantity, manaValue, card } of spells) {
    const slot = Math.min(Math.floor(manaValue), CURVE_END)
    stats.curve[slot] = (stats.curve[slot] ?? 0) + quantity
    manaValues += manaValue * quantity
    for (const [, symbol = ''] of card.manaCost.matchAll(/\{([^}]+)\}/g)) {
      for (const mana of MANA) if (symbol.split('/').includes(mana)) stats.symbols[mana] += quantity
    }
  }
  const spellCount = spells.reduce((sum, { quantity }) => sum + quantity, 0)
  if (spellCount) stats.averageManaValue = manaValues / spellCount

  const deckColors = COLORS.filter((color) => stats.symbols[color] > 0)
  for (const card of played) {
    const type = mainType(card.card.typeLine)
    stats.types[type] += card.quantity
    for (const mana of producedMana(card, deckColors)) {
      stats.sources[mana][type === 'land' ? 'lands' : 'others'] += card.quantity
    }
  }

  for (const { section, quantity, card } of list) {
    if (section === 'maybe') continue
    if (card.price === null) stats.withoutPrice += quantity
    else stats.price += card.price * quantity
  }
  return stats
}

const record = <Key extends string, Value>(keys: readonly Key[], value: () => Value) =>
  Object.fromEntries(keys.map((key) => [key, value()])) as Record<Key, Value>

/** The type a card is listed under, taken from its front face. */
export function mainType(typeLine: string): CardType {
  const words = (typeLine.split(' // ')[0] ?? '').toLowerCase().split(' ')
  return TYPE_PRIORITY.find((type) => words.includes(type)) ?? 'other'
}

/** Mana a permanent makes with its own abilities. "Any color" means the colors the deck needs. */
function producedMana({ card }: DeckCard, deckColors: Mana[]): Mana[] {
  const isLand = /\bLand\b/.test(card.typeLine)
  if (!isLand && ['instant', 'sorcery'].includes(mainType(card.typeLine))) return []
  const found = new Set<Mana>()
  const addAll = (mana: Mana[]) => {
    for (const each of mana) found.add(each)
  }
  // The mana ability of basic land types is only reminder text, but on other cards that text explains Treasures.
  const text = isLand ? card.oracleText : card.oracleText.replace(/\([^)]*\)/g, '')
  for (const [, effect = ''] of text.matchAll(/: Add ([^.]*)/g)) {
    addAll(MANA.filter((mana) => effect.includes(`{${mana}}`)))
    if (/\b(color|colors|type)\b/.test(effect)) addAll(deckColors)
  }
  if (isLand) {
    for (const [, wanted = ''] of text.matchAll(/earch your library for (.*?) cards?\b/g)) {
      const basics = Object.entries(BASIC_LAND).filter(([name]) => wanted.includes(name))
      addAll(basics.map(([, mana]) => mana))
      if (/\bland$/.test(wanted) && !basics.length) addAll(deckColors)
    }
  }
  return [...found]
}
