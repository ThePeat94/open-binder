import type { Sort } from '../../../shared/api.ts'

export const SORT_OPTIONS: { value: Sort; label: string; descFirst?: boolean }[] = [
  { value: 'released', label: 'Neueste', descFirst: true },
  { value: 'name', label: 'Name' },
  { value: 'cmc', label: 'Manawert' },
  { value: 'price', label: 'Preis', descFirst: true },
]
