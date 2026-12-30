import { CARD_TYPE_LABEL, COLOR_LABEL, MANA_LABEL, RARITY_LABEL } from '../../format.ts'
import type { Rarity } from '../../shared/api.ts'
import type { BinderSort, ColorGroup } from '../../shared/collections.ts'
import type { CardType } from '../../shared/decks.ts'
import type { EntryGroup } from './groups.ts'
import { t } from './messages.tsx'

const COLOR_GROUP_LABEL: Record<ColorGroup, string> = {
  ...COLOR_LABEL,
  multi: t.multicolored,
  colorless: MANA_LABEL.C,
  land: CARD_TYPE_LABEL.land,
}

export function describeGroup(sort: BinderSort, { key, entries }: Pick<EntryGroup, 'key' | 'entries'>): string {
  switch (sort) {
    case 'color':
      return COLOR_GROUP_LABEL[key as ColorGroup]
    case 'type':
      return CARD_TYPE_LABEL[key as CardType]
    case 'rarity':
      return RARITY_LABEL[key as Rarity]
    case 'cmc':
      return t.manaValueOf(Number(key))
    default:
      return entries[0]?.card.setName ?? ''
  }
}

export function markColor(sort: BinderSort, key: string): string | undefined {
  if (sort === 'rarity') return `var(--rarity-${key})`
  if (sort === 'color') return `var(--mana-${key === 'colorless' || key === 'land' ? 'none' : key.toLowerCase()})`
}
