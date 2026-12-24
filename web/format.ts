import type { Rarity } from '../shared/api.ts'
import { type Condition, type Finish, type Language, UNSORTED, UNSORTED_NAME } from '../shared/collections.ts'
import type { CardType, Section } from '../shared/decks.ts'
import { COLOR_LABEL as COLOR_LABELS } from '../shared/messages.ts'
import { locale } from './i18n.ts'

export { FORMAT_LABEL } from '../shared/api.ts'
export const COLOR_LABEL = COLOR_LABELS[locale]

/** Without a collection it is the name for the cards of all collections together. */
export function collectionName(collection?: { id: number; name: string }): string {
  if (!collection) return 'Alle Karten'
  return collection.id === UNSORTED ? UNSORTED_NAME[locale] : collection.name
}

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const euroChange = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', signDisplay: 'exceptZero' })
const percentChange = new Intl.NumberFormat('de-DE', {
  style: 'percent',
  signDisplay: 'exceptZero',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const integer = new Intl.NumberFormat('de-DE')
const decimal = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const day = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' })

export const formatPrice = (price: number | null) => (price === null ? '–' : euro.format(price))
export const formatPriceChange = (euros: number) => euroChange.format(euros)
export const formatPercentChange = (percent: number) => percentChange.format(percent / 100)
export const formatCount = (count: number) => integer.format(count)
export const formatDecimal = (value: number) => decimal.format(value)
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

export const SECTION_LABEL: Record<Section, string> = {
  commander: 'Commander',
  main: 'Hauptdeck',
  side: 'Sideboard',
  maybe: 'Vielleicht',
}

export const CARD_TYPE_LABEL: Record<CardType, string> = {
  creature: 'Kreaturen',
  planeswalker: 'Planeswalker',
  battle: 'Schlachten',
  instant: 'Spontanzauber',
  sorcery: 'Hexereien',
  artifact: 'Artefakte',
  enchantment: 'Verzauberungen',
  land: 'Länder',
  other: 'Sonstige',
}

export const FINISH_LABEL: Record<Finish, string> = { nonfoil: 'Normal', foil: 'Foil', etched: 'Etched Foil' }

export const CONDITION_LABEL: Record<Condition, string> = {
  mint: 'Mint',
  near_mint: 'Near Mint',
  excellent: 'Excellent',
  good: 'Good',
  light_played: 'Light Played',
  played: 'Played',
  poor: 'Poor',
}

export const LANGUAGE_LABEL: Record<Language, string> = {
  en: 'Englisch',
  de: 'Deutsch',
  fr: 'Französisch',
  it: 'Italienisch',
  es: 'Spanisch',
  pt: 'Portugiesisch',
  ja: 'Japanisch',
  ko: 'Koreanisch',
  ru: 'Russisch',
  zhs: 'Chinesisch (vereinfacht)',
  zht: 'Chinesisch (traditionell)',
}

export const describeCopy = (copy: { finish: Finish; language: Language; condition: Condition }) =>
  [FINISH_LABEL[copy.finish], LANGUAGE_LABEL[copy.language], CONDITION_LABEL[copy.condition]].join(', ')

const CONDITION_CODE: Record<Condition, string> = {
  mint: 'MT',
  near_mint: 'NM',
  excellent: 'EX',
  good: 'GD',
  light_played: 'LP',
  played: 'PL',
  poor: 'PO',
}

/** The abbreviations collectors know from Cardmarket, for example "Foil DE NM". */
export const describeCopyShort = (copy: { finish: Finish; language: Language; condition: Condition }) =>
  [
    copy.finish === 'nonfoil' ? '' : copy.finish === 'foil' ? 'Foil' : 'Etched',
    copy.language.toUpperCase(),
    CONDITION_CODE[copy.condition],
  ]
    .filter(Boolean)
    .join(' ')
