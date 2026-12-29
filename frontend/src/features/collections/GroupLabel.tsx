import { CARD_TYPE_LABEL, COLOR_LABEL, formatCards, MANA_LABEL, RARITY_LABEL } from '../../format.ts'
import type { Rarity } from '../../shared/api.ts'
import type { ColorGroup, EntrySort } from '../../shared/collections.ts'
import type { CardType } from '../../shared/decks.ts'
import classes from './GroupLabel.module.css'
import type { EntryGroup } from './groups.ts'
import { t } from './messages.tsx'

const COLOR_GROUP_LABEL: Record<ColorGroup, string> = {
  ...COLOR_LABEL,
  multi: t.multicolored,
  colorless: MANA_LABEL.C,
  land: CARD_TYPE_LABEL.land,
}

/** What the cards of a group have in common, and how many there are. */
export function GroupLabel({ sort, group }: { sort: EntrySort; group: EntryGroup }) {
  const color = markColor(sort, group.key ?? '')
  return (
    <span className={classes.label}>
      {color && <span className={classes.mark} style={{ background: color }} />}
      <span className={classes.name}>{describeGroup(sort, group)}</span>
      <span className={`${classes.cards} numbers`}>{formatCards(group.cards)}</span>
    </span>
  )
}

function describeGroup(sort: EntrySort, { key, entries }: EntryGroup): string {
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

function markColor(sort: EntrySort, key: string): string | undefined {
  if (sort === 'rarity') return `var(--rarity-${key})`
  if (sort === 'color') return `var(--mana-${key === 'colorless' || key === 'land' ? 'none' : key.toLowerCase()})`
}
