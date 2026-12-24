import type { Sort } from '../../../shared/api.ts'
import { t } from './messages.ts'

export const SORT_OPTIONS: { value: Sort; label: string; descFirst?: boolean }[] = [
  { value: 'released', label: t.newest, descFirst: true },
  { value: 'name', label: t.name },
  { value: 'cmc', label: t.manaValue },
  { value: 'price', label: t.price, descFirst: true },
  { value: 'number', label: t.numberInSet },
]
