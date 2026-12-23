import type { Format, Rarity } from '../shared/api.ts'

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const integer = new Intl.NumberFormat('de-DE')
const day = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' })

export const formatPrice = (price: number | null) => (price === null ? '–' : euro.format(price))
export const formatCount = (count: number) => integer.format(count)
export const formatCards = (count: number) => (count === 1 ? '1 Karte' : `${formatCount(count)} Karten`)
export const formatDate = (date: string) => day.format(new Date(date))

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  mythic: 'Mythic',
  special: 'Special',
  bonus: 'Bonus',
}

export const FORMAT_LABEL: Record<Format, string> = {
  standard: 'Standard',
  pioneer: 'Pioneer',
  modern: 'Modern',
  legacy: 'Legacy',
  vintage: 'Vintage',
  commander: 'Commander',
  pauper: 'Pauper',
  paupercommander: 'Pauper Commander',
  brawl: 'Brawl',
  oathbreaker: 'Oathbreaker',
  premodern: 'Premodern',
  oldschool: 'Old School',
}
