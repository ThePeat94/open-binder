import { defineMessages, locale } from './i18n.ts'
import type { Rarity } from './shared/api.ts'
import { type Condition, type Finish, type Language, UNSORTED, UNSORTED_NAME } from './shared/collections.ts'
import type { CardType, Mana, Section } from './shared/decks.ts'
import { COLOR_LABEL as COLOR_LABELS } from './shared/messages.ts'

export { FORMAT_LABEL } from './shared/api.ts'

const t = defineMessages({
  en: { card: 'card', cards: 'cards', allCards: 'All cards', colorless: 'Colorless' },
  de: { card: 'Karte', cards: 'Karten', allCards: 'Alle Karten', colorless: 'Farblos' },
})

export const COLOR_LABEL = COLOR_LABELS[locale]
export const MANA_LABEL: Record<Mana, string> = { ...COLOR_LABEL, C: t.colorless }

/** Without a collection it is the name for the cards of all collections together. */
export function collectionName(collection?: { id: number; name: string }): string {
  if (!collection) return t.allCards
  return collection.id === UNSORTED ? UNSORTED_NAME[locale] : collection.name
}

export const FORMAT_LOCALE = { en: 'en-GB', de: 'de-DE' }[locale]

const euro = new Intl.NumberFormat(FORMAT_LOCALE, { style: 'currency', currency: 'EUR' })
const euroChange = new Intl.NumberFormat(FORMAT_LOCALE, {
  style: 'currency',
  currency: 'EUR',
  signDisplay: 'exceptZero',
})
const percentChange = new Intl.NumberFormat(FORMAT_LOCALE, {
  style: 'percent',
  signDisplay: 'exceptZero',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const percent = new Intl.NumberFormat(FORMAT_LOCALE, { style: 'percent' })
const integer = new Intl.NumberFormat(FORMAT_LOCALE)
const decimal = new Intl.NumberFormat(FORMAT_LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const day = new Intl.DateTimeFormat(FORMAT_LOCALE, { dateStyle: 'medium' })

export type CardNames = {
  name: string
  /** Another name than the one in the rules. */
  flavorName?: string | null
  /** The name in the language of the copy. */
  localName?: string | null
}

/** What is printed on the card, and the name in the rules if nobody would find the card without it. */
export function namesOf({ name, flavorName, localName }: CardNames): { printed: string; original: string | null } {
  const printed = localName ?? flavorName ?? name
  return { printed, original: flavorName && printed !== name ? name : null }
}

/** As plain text what `CardName` shows. */
export function fullName(card: CardNames): string {
  const { printed, original } = namesOf(card)
  return original ? `${printed} (${original})` : printed
}

/** Tells the printings of a card apart, for example "MH2 #141". */
export const printingCode = ({ setCode, collectorNumber }: { setCode: string; collectorNumber: string }) =>
  `${setCode.toUpperCase()} #${collectorNumber}`

export const formatPrice = (price: number | null) => (price === null ? '–' : euro.format(price))
export const formatPriceChange = (euros: number) => euroChange.format(euros)
export const formatPercentChange = (percent: number) => percentChange.format(percent / 100)
export const formatPercent = (value: number) => percent.format(value / 100)
/** A part never looks like nothing or like everything because of the rounding. */
export function formatShare(percent: number): string {
  if (percent > 0 && percent < 1) return `<${formatPercent(1)}`
  if (percent > 99 && percent < 100) return `>${formatPercent(99)}`
  return formatPercent(percent)
}
export const formatCount = (count: number) => integer.format(count)
export const formatDecimal = (value: number) => decimal.format(value)
export const formatCards = (count: number) => `${formatCount(count)} ${count === 1 ? t.card : t.cards}`
export const formatDate = (date: string) => day.format(new Date(date))

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  mythic: 'Mythic',
  special: 'Special',
  bonus: 'Bonus',
}

export const SECTION_LABEL: Record<Section, string> = defineMessages({
  en: { commander: 'Commander', main: 'Main deck', side: 'Sideboard', maybe: 'Maybeboard' },
  de: { commander: 'Commander', main: 'Hauptdeck', side: 'Sideboard', maybe: 'Vielleicht' },
})

export const CARD_TYPE_LABEL: Record<CardType, string> = defineMessages({
  en: {
    creature: 'Creatures',
    planeswalker: 'Planeswalkers',
    battle: 'Battles',
    instant: 'Instants',
    sorcery: 'Sorceries',
    artifact: 'Artifacts',
    enchantment: 'Enchantments',
    land: 'Lands',
    other: 'Others',
  },
  de: {
    creature: 'Kreaturen',
    planeswalker: 'Planeswalker',
    battle: 'Schlachten',
    instant: 'Spontanzauber',
    sorcery: 'Hexereien',
    artifact: 'Artefakte',
    enchantment: 'Verzauberungen',
    land: 'Länder',
    other: 'Sonstige',
  },
})

export const FINISH_LABEL: Record<Finish, string> = { nonfoil: 'Normal', foil: 'Foil', etched: 'Etched Foil' }

export const FINISH_SHORT: Record<Finish, string> = { nonfoil: 'Normal', foil: 'Foil', etched: 'Etched' }

export const CONDITION_LABEL: Record<Condition, string> = {
  mint: 'Mint',
  near_mint: 'Near Mint',
  excellent: 'Excellent',
  good: 'Good',
  light_played: 'Light Played',
  played: 'Played',
  poor: 'Poor',
}

export const LANGUAGE_LABEL: Record<Language, string> = defineMessages({
  en: {
    en: 'English',
    de: 'German',
    fr: 'French',
    it: 'Italian',
    es: 'Spanish',
    pt: 'Portuguese',
    ja: 'Japanese',
    ko: 'Korean',
    ru: 'Russian',
    zhs: 'Chinese (simplified)',
    zht: 'Chinese (traditional)',
  },
  de: {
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
  },
})

export const describeCopy = (copy: { finish: Finish; language: Language; condition: Condition }) =>
  [FINISH_LABEL[copy.finish], LANGUAGE_LABEL[copy.language], CONDITION_LABEL[copy.condition]].join(', ')

/** The abbreviations that collectors know from Cardmarket. */
export const CONDITION_CODE: Record<Condition, string> = {
  mint: 'MT',
  near_mint: 'NM',
  excellent: 'EX',
  good: 'GD',
  light_played: 'LP',
  played: 'PL',
  poor: 'PO',
}

/** For example "Foil DE NM". */
export const describeCopyShort = (
  copy: { finish: Finish; language: Language; condition: Condition },
  { unusualOnly = false } = {},
) =>
  [
    copy.finish === 'nonfoil' ? '' : FINISH_SHORT[copy.finish],
    unusualOnly && copy.language === 'en' ? '' : copy.language.toUpperCase(),
    unusualOnly && copy.condition === 'near_mint' ? '' : CONDITION_CODE[copy.condition],
  ]
    .filter(Boolean)
    .join(' ')
