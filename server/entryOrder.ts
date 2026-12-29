import { COLORS } from '../shared/api.ts'
import { COLOR_GROUPS, type EntrySort, type GroupedSort, RARITY_ORDER } from '../shared/collections.ts'
import { TYPE_PRIORITY } from '../shared/deckStats.ts'
import { CARD_TYPES } from '../shared/decks.ts'
import { numberOrder } from './numberOrder.ts'

const FRONT_TYPES = `' ' || lower(substr(type_line, 1, instr(type_line || ' // ', ' // ') - 1)) || ' '`

/** The same as `mainType`, for use in SQL. */
const MAIN_TYPE = `CASE ${TYPE_PRIORITY.map((type) => `WHEN ${FRONT_TYPES} LIKE '% ${type} %' THEN '${type}'`).join(' ')}
  ELSE 'other' END`

const COLOR = `CASE colors ${COLORS.map((color, bit) => `WHEN ${1 << bit} THEN '${color}'`).join(' ')}
  WHEN 0 THEN iif(${MAIN_TYPE} = 'land', 'land', 'colorless') ELSE 'multi' END`

const GROUP: Record<GroupedSort, string> = {
  color: COLOR,
  type: MAIN_TYPE,
  rarity: 'rarity',
  set: 'set_code',
  cmc: 'CAST(cmc AS TEXT)',
}

const SORT_COLUMN: Record<Exclude<EntrySort, 'set'>, string> = {
  added: 'added_at',
  name: 'search_name',
  quantity: 'quantity',
  price: 'price',
  released: 'released_at',
  cmc: 'cmc',
  color: placeIn(COLOR_GROUPS),
  type: placeIn(CARD_TYPES),
  rarity: placeIn(RARITY_ORDER),
}

/** The place of the column `grp` in a list. */
function placeIn(groups: readonly string[]): string {
  return `CASE grp ${groups.map((group, index) => `WHEN '${group}' THEN ${index}`).join(' ')} END`
}

/** The group of an entry in this order, null when the order does not make groups. */
export const groupOf = (sort: EntrySort) => (sort in GROUP ? GROUP[sort as GroupedSort] : 'NULL')

/** Needs `groupOf` as the column `grp` and the view `set_days`. */
export function entryOrder(sort: EntrySort, desc: boolean): string {
  const direction = desc ? 'DESC' : 'ASC'
  if (sort === 'set') return `set_day ${direction}, ${numberOrder(false)}`
  return `${SORT_COLUMN[sort]} ${direction} NULLS LAST, search_name`
}
