import { CARD_TYPE_LABEL, MANA_LABEL, RARITY_LABEL } from '../../format.ts'
import { SEARCH_FORMAT_LABEL, type SetInfo } from '../../shared/api.ts'
import { MANA, type Mana } from '../../shared/decks.ts'
import {
  isColorCount,
  isOldCollection,
  type Operator,
  type Property,
  parseColors,
  parseFormat,
  parseRarities,
  parseSets,
  parseStat,
  type Stat,
  type Term,
} from '../../shared/query.ts'
import { hasEffect, MAIN_TYPES } from './filters.ts'
import { t } from './messages.ts'

type FilterLabel = {
  text: string
  /** Shown as mana symbols behind the text. */
  mana: Mana[]
}

const SIGN: Record<Operator, string> = { ':': '=', '=': '=', '!=': '≠', '<': '<', '>': '>', '<=': '≤', '>=': '≥' }

/** With the names of the colors, for a place that cannot show symbols. */
export const nameOf = ({ text, mana }: FilterLabel) => [text, ...mana.map((symbol) => MANA_LABEL[symbol])].join(' ')

/** What one part of the search means, in the words of the filters. */
export function describeFilter(term: Term, sets: SetInfo[] = []): FilterLabel {
  const { kind, negated, value } = term
  if (kind === 'is' && value.toLowerCase() === 'owned') return { text: negated ? t.missing : t.owned, mana: [] }
  const codes = sets.map(({ code }) => code)
  if (kind === 'collection' || isOldCollection(term, codes))
    return { text: negated ? t.notInCollection(value) : t.inCollection(value), mana: [] }
  if (kind === 'printed') return { text: describePrinted(term, sets), mana: [] }
  const text = describe(term, sets)
  return {
    text: negated ? t.without(kind === 'group' && text.includes(t.and) ? `(${text})` : text) : text,
    mana: kind === 'color' || kind === 'identity' ? readMana(value) : [],
  }
}

/** For example "Type goblin or (Type elf and Rare)". */
function describeGroup(alternatives: Term[][], sets: SetInfo[]): string {
  const join = (texts: string[], word: string, other: string) =>
    texts.length > 1 ? texts.map((text) => (text.includes(other) ? `(${text})` : text)).join(word) : texts.join('')
  const either = alternatives
    .map((terms) => terms.filter(hasEffect).map((term) => nameOf(describeFilter(term, sets))))
    .filter((texts) => texts.length > 0)
    .map((texts) => join(texts, t.and, t.or))
  return join(either, t.or, t.and)
}

function describe({ kind, operator, value, alternatives }: Term, sets: SetInfo[]): string {
  switch (kind) {
    case 'group':
      return describeGroup(alternatives, sets)
    case 'exact':
      return t.exactName(value)
    case 'type':
      return value.split(',').map(describeType).join(t.or)
    case 'text':
      return t.withText(value)
    case 'color':
      if (isColorCount(value)) return describeColorCount(operator, value)
      if (operator === '=') return t.exactly
      return operator === ':' || operator === '>=' ? t.color : `${t.color} ${SIGN[operator]}`
    case 'identity':
      if (isColorCount(value)) return `${t.commander}: ${describeColorCount(operator, value)}`
      return operator === ':' || operator === '<=' ? t.commander : `${t.commander} ${SIGN[operator]}`
    case 'mana':
      return `${t.cost} ${SIGN[operator === ':' ? '>=' : operator]} ${value.toUpperCase()}`
    case 'devotion':
      return `${t.devotion} ${SIGN[operator === ':' ? '>=' : operator]} ${value.toUpperCase()}`
    case 'fulltext':
      return t.withFullText(value)
    case 'mv':
    case 'power':
    case 'toughness':
    case 'powtou':
    case 'loyalty':
      return describeStat(kind, operator, value)
    case 'rarity':
      if (operator === ':' || operator === '=') return nameRarities(value)
      return `${t.rarity} ${SIGN[operator]} ${nameRarities(value)}`
    case 'set':
      return nameSets(value, sets)
    case 'format':
      return `${t.legalIn} ${nameOfFormat(value)}`
    case 'banned':
      return `${t.bannedIn} ${nameOfFormat(value)}`
    case 'restricted':
      return `${t.restrictedIn} ${nameOfFormat(value)}`
    case 'artist':
      return t.illustratedBy(value)
    case 'number':
      return `${t.numberInSet} ${SIGN[operator]} ${value}`
    case 'date':
      return `${t.released} ${SIGN[operator]} ${value}`
    case 'price':
      return `${t.price} ${SIGN[operator]} ${t.euros(value)}`
    case 'prints':
    case 'sets':
      return `${t[kind]} ${SIGN[operator]} ${value}`
    case 'is':
      return t.properties[value.toLowerCase() as Exclude<Property, 'owned'>]
    case 'include':
      return t.extras
    case 'owned':
      return `${t.owned} ${SIGN[operator]} ${value}`
    case 'tag':
      return `${t.tag} ${value}`
    default:
      return value
  }
}

const nameRarities = (value: string) => (parseRarities(value) ?? []).map((rarity) => RARITY_LABEL[rarity]).join(t.or)

const nameSets = (value: string, sets: SetInfo[]) =>
  parseSets(value)
    .map((set) => sets.find(({ code }) => code === set.toLowerCase())?.name ?? `${t.set} ${set}`)
    .join(t.or)

function describePrinted({ negated, value }: Term, sets: SetInfo[]): string {
  const where = parseRarities(value) ? t.asRarity(nameRarities(value)) : t.inSet(nameSets(value, sets))
  return `${negated ? t.neverPrinted : t.everPrinted} ${where}`
}

function describeColorCount(operator: Operator, value: string): string {
  const isExact = operator === ':' || operator === '='
  if (/\d/.test(value)) return isExact ? t.colors(value) : `${SIGN[operator]} ${t.colors(value)}`
  return operator === '!=' || operator === '<' ? t.without(t.multicolored) : t.multicolored
}

function nameOfFormat(value: string): string {
  const format = parseFormat(value)
  return format ? SEARCH_FORMAT_LABEL[format] : value
}

function describeStat(stat: Stat, operator: Operator, value: string): string {
  const other = parseStat(value)
  const parity = ({ even: t.even, odd: t.odd } as Record<string, string>)[value.toLowerCase()]
  if (parity) return `${t.stats[stat]} ${operator === '!=' ? '≠ ' : ''}${parity}`
  return `${t.stats[stat]} ${SIGN[operator]} ${other ? t.stats[other] : value}`
}

function describeType(value: string): string {
  const type = MAIN_TYPES.find((type) => type === value.toLowerCase())
  return type ? CARD_TYPE_LABEL[type] : `${t.type} ${value}`
}

function readMana(value: string): Mana[] {
  const letters = parseColors(value)
  return letters === null ? [] : MANA.filter((mana) => (letters || 'C').includes(mana))
}
