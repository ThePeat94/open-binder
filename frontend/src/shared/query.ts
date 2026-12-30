import { COLORS, RARITIES, type Rarity, SEARCH_FORMAT_LABEL, type SearchFormat } from './api.ts'
import type { Message } from './messages.ts'

type TermKind =
  | 'name'
  | 'exact'
  | 'type'
  | 'text'
  | 'fulltext'
  | 'color'
  | 'identity'
  | 'mana'
  | 'devotion'
  | 'mv'
  | 'power'
  | 'toughness'
  | 'powtou'
  | 'loyalty'
  | 'rarity'
  | 'set'
  | 'format'
  | 'banned'
  | 'restricted'
  | 'artist'
  | 'number'
  | 'date'
  | 'price'
  | 'prints'
  | 'sets'
  | 'printed'
  | 'include'
  | 'is'
  | 'owned'
  | 'tag'
  | 'collection'
export type Operator = ':' | '=' | '!=' | '<' | '>' | '<=' | '>='

/** One part of a search text, or a group of them in brackets. */
export type Term = {
  kind: TermKind | 'group' | 'unknown'
  operator: Operator
  value: string
  negated: boolean
  /** Only in a group. A card has to match all terms of at least one of them. */
  alternatives: Term[][]
  start: number
  /** As typed, with the quote at the end that may still be missing. */
  text: string
  problem?: Message
}

/** A piece of the text as the search bar colors it. */
type Token = {
  kind: Term['kind'] | '(' | ')' | 'or'
  start: number
  end: number
  /** Where the value begins, which has another color than its key. */
  valueStart: number
  /** What a bracket or an "or" does not have. */
  term?: Term
  problem?: Message
}

const KEYS: Record<string, TermKind> = {
  name: 'name',
  n: 'name',
  type: 'type',
  t: 'type',
  oracle: 'text',
  o: 'text',
  fulloracle: 'fulltext',
  fo: 'fulltext',
  color: 'color',
  c: 'color',
  identity: 'identity',
  id: 'identity',
  ci: 'identity',
  mana: 'mana',
  m: 'mana',
  devotion: 'devotion',
  manavalue: 'mv',
  mv: 'mv',
  cmc: 'mv',
  power: 'power',
  pow: 'power',
  toughness: 'toughness',
  tou: 'toughness',
  powtou: 'powtou',
  pt: 'powtou',
  loyalty: 'loyalty',
  loy: 'loyalty',
  rarity: 'rarity',
  r: 'rarity',
  set: 'set',
  s: 'set',
  edition: 'set',
  e: 'set',
  format: 'format',
  f: 'format',
  banned: 'banned',
  restricted: 'restricted',
  artist: 'artist',
  a: 'artist',
  number: 'number',
  cn: 'number',
  date: 'date',
  year: 'date',
  eur: 'price',
  prints: 'prints',
  paperprints: 'prints',
  sets: 'sets',
  papersets: 'sets',
  in: 'printed',
  include: 'include',
  is: 'is',
  not: 'is',
  owned: 'owned',
  tag: 'tag',
  col: 'collection',
  collection: 'collection',
}

/** The fields that only Scryfall has. */
const MISSING = [
  'keyword',
  'kw',
  'produces',
  'flavor',
  'ft',
  'watermark',
  'wm',
  'border',
  'frame',
  'stamp',
  'st',
  'block',
  'b',
  'group',
  'g',
  'cube',
  'otag',
  'oracletag',
  'function',
  'atag',
  'arttag',
  'art',
  'language',
  'lang',
  'game',
  'usd',
  'tix',
  'edhrec',
  'edhrecrank',
  'new',
  'has',
  'artists',
  'illustrations',
  'cheapest',
]

/** The kinds with values that can be larger or smaller. For the others, != is the same as a minus. */
const COMPARED: Term['kind'][] = [
  'color',
  'identity',
  'mana',
  'devotion',
  'mv',
  'power',
  'toughness',
  'powtou',
  'loyalty',
  'rarity',
  'number',
  'date',
  'price',
  'prints',
  'sets',
  'owned',
]

/** The numbers on a card, which can also be compared with each other. */
const STATS = ['mv', 'power', 'toughness', 'powtou', 'loyalty'] as const
export type Stat = (typeof STATS)[number]

/** What "is:" can ask for. */
const PROPERTIES = ['owned', 'nonfoil', 'foil', 'etched', 'permanent', 'spell', 'historic'] as const
export type Property = (typeof PROPERTIES)[number]

/** The kinds that the filters write. */
const SHORT_KEY = {
  type: 't',
  text: 'o',
  color: 'c',
  identity: 'id',
  mv: 'mv',
  rarity: 'r',
  set: 's',
  format: 'f',
  include: 'include',
  is: 'is',
  owned: 'owned',
  tag: 'tag',
  collection: 'col',
} satisfies Partial<Record<TermKind, string>>

const COLOR_NAMES: Record<string, string> = {
  white: 'W',
  blue: 'U',
  black: 'B',
  red: 'R',
  green: 'G',
  colorless: '',
  c: '',
  azorius: 'WU',
  dimir: 'UB',
  rakdos: 'BR',
  gruul: 'RG',
  selesnya: 'WG',
  orzhov: 'WB',
  izzet: 'UR',
  golgari: 'BG',
  boros: 'WR',
  simic: 'UG',
  esper: 'WUB',
  grixis: 'UBR',
  jund: 'BRG',
  naya: 'WRG',
  bant: 'WUG',
  abzan: 'WBG',
  jeskai: 'WUR',
  sultai: 'UBG',
  mardu: 'WBR',
  temur: 'URG',
  silverquill: 'WB',
  prismari: 'UR',
  witherbloom: 'BG',
  lorehold: 'WR',
  quandrix: 'UG',
  chaos: 'UBRG',
  aggression: 'WBRG',
  altruism: 'WURG',
  growth: 'WUBG',
  artifice: 'WUBR',
}

const RARITY_LETTERS: Record<string, Rarity> = { c: 'common', u: 'uncommon', r: 'rare', m: 'mythic' }

const TOKEN = /(-?)([()])|(-?)(?:(!)|([a-z]+)(<=|>=|!=|[:=<>]))?("(?:\\.|[^"\\])*"?|[^\s"()]+)/gi
const MANA_COST = /^(\d{1,9}|[wubrgcsxyz]|\{(\d{1,9}|[wubrgcsxyz](\/[wubrg])?(\/p)?|2\/[wubrg])\})+$/i
const DEVOTION = /^([wubrg]|\{[wubrg](\/[wubrg])?\})\1*$/i
const DATE = /^(\d{4}(-\d{2}(-\d{2})?)?|now|today|[a-z0-9]{2,6})$/i
const MAX_TERMS = 100
const MAX_DEPTH = 10
/** These go through all cards once more, so one of them counts like several others. */
const COSTLY: Term['kind'][] = ['mana', 'devotion', 'artist', 'prints', 'sets', 'printed']
const COSTLY_TERMS = 10

/** With the codes of all sets, it also says that "in:Trade" is no set. */
export function readTokens(query: string, sets: string[] = []): Token[] {
  let depth = 0
  let terms = 0
  return [...query.matchAll(TOKEN)].map((match) => {
    const [whole, , bracket, , , , , raw = ''] = match
    const start = match.index
    const end = start + whole.length
    const isOr = whole.toLowerCase() === 'or'
    let problem: Message | undefined
    if (bracket === ')' && depth === 0) problem = { id: 'loneBracket' }
    else if (bracket) depth += bracket === '(' ? 1 : -1
    const term = bracket || isOr ? undefined : readTerm(match)
    if (term) terms += COSTLY.includes(term.kind) ? COSTLY_TERMS : 1
    if (term && isOldCollection(term, sets)) problem = { id: 'collectionsAreCol', value: term.value }
    if (depth > MAX_DEPTH || terms > MAX_TERMS) problem = { id: 'tooManyTerms' }
    if (!term) return { kind: isOr ? 'or' : bracket === '(' ? '(' : ')', start, end, valueStart: end, problem }
    return { kind: term.kind, start, end, valueStart: end - raw.length, term, problem: problem ?? term.problem }
  })
}

function readTerm(match: RegExpExecArray): Term {
  const [text, , , minus, mark, key = '', typed = ':', raw = ''] = match
  const isQuoted = raw.startsWith('"')
  const isOpen = isQuoted && !/^"(\\.|[^"\\])*"$/.test(raw)
  const kind = key ? (KEYS[key.toLowerCase()] ?? 'unknown') : mark ? 'exact' : 'name'
  const isCompared = kind === 'unknown' || COMPARED.includes(kind)
  const isOpposite = typed === '!=' && !isCompared
  const term: Term = {
    kind,
    operator: isOpposite ? '=' : (typed as Operator),
    value: isQuoted ? raw.replace(/^"|"$/g, '').replace(/\\(.)/g, '$1') : raw,
    negated: [minus === '-', isOpposite, key.toLowerCase() === 'not'].filter(Boolean).length % 2 === 1,
    alternatives: [],
    start: match.index,
    text: isOpen ? `${text}"` : text,
  }
  const problem: Message | undefined =
    kind === 'unknown'
      ? { id: MISSING.includes(key.toLowerCase()) ? 'missingField' : 'unknownField', key }
      : isOrdering(term) && !isCompared
        ? { id: 'onlyEquals', key }
        : findProblem(term)
  return problem ? { ...term, problem } : term
}

/** Answers what a card has to match. An "or" outside of brackets makes one group of the whole text. */
export function parseQuery(query: string): Term[] {
  const newGroup = (start: number, negated: boolean): Term => ({
    kind: 'group',
    operator: ':',
    value: '',
    negated,
    alternatives: [[]],
    start,
    text: '',
  })
  const whole = newGroup(0, false)
  const open = [whole]
  for (const { kind, start, term, problem } of readTokens(query)) {
    const inner = open.at(-1) ?? whole
    if (kind === '(') {
      // What is too deep goes into the group around it.
      const group = problem ? inner : newGroup(start, query[start] === '-')
      if (group !== inner) inner.alternatives.at(-1)?.push(group)
      open.push(group)
    } else if (kind === ')' && open.length > 1) open.pop()
    else if (kind === 'or') inner.alternatives.push([])
    else if (term) inner.alternatives.at(-1)?.push(term)
  }
  const alternatives = withoutGaps(whole.alternatives)
  return alternatives.length > 1 ? [{ ...whole, alternatives }] : (alternatives[0] ?? [])
}

/** Ignores an "or" with nothing on one of its sides, as while somebody is typing. */
const withoutGaps = (alternatives: Term[][]): Term[][] =>
  alternatives
    .map((terms) =>
      terms
        .map((term) => (term.kind === 'group' ? { ...term, alternatives: withoutGaps(term.alternatives) } : term))
        .filter((term) => term.kind !== 'group' || term.alternatives.length > 0),
    )
    .filter((terms) => terms.length > 0)

const isOrdering = ({ operator }: Pick<Term, 'operator'>) => /[<>]/.test(operator)

function findProblem(term: Term): Message | undefined {
  const { kind, value } = term
  switch (kind) {
    case 'color':
    case 'identity':
      return parseColors(value) === null && !isColorCount(value) ? { id: 'notAColor', value } : undefined
    case 'mana':
      return MANA_COST.test(value) ? undefined : { id: 'notAManaCost', value }
    case 'devotion':
      return DEVOTION.test(value) ? undefined : { id: 'notADevotion', value }
    case 'mv':
      return isStat(value) || (isParity(value) && !isOrdering(term)) ? undefined : { id: 'notAManaValue', value }
    case 'power':
    case 'toughness':
    case 'powtou':
    case 'loyalty':
      return isStat(value) ? undefined : { id: 'notANumber', value }
    case 'rarity': {
      const rarities = parseRarities(value)
      return rarities && (rarities.length === 1 || !isOrdering(term)) ? undefined : { id: 'notARarity', value }
    }
    case 'number':
      return value && (isNumber(value) || !isOrdering(term)) ? undefined : { id: 'notANumber', value }
    case 'date':
      return DATE.test(value) ? undefined : { id: 'notADate', value }
    case 'price':
    case 'prints':
    case 'sets':
      return isNumber(value) ? undefined : { id: 'notANumber', value }
    case 'format':
    case 'banned':
    case 'restricted':
      return parseFormat(value) === null ? { id: 'notAFormat', value } : undefined
    case 'owned':
      return isNumber(value) ? undefined : { id: 'notAQuantity', value }
    case 'is':
      return PROPERTIES.includes(value.toLowerCase() as Property) ? undefined : { id: 'notAnIs', value }
    case 'include':
      return value === 'extras' ? undefined : { id: 'onlyIncludeExtras' }
    default:
      return undefined
  }
}

export const isNumber = (value: string) => /^\s*([+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?)?\s*$/i.test(value)

/** Another number on the card, as in pow>tou. */
export const parseStat = (value: string): Stat | null => {
  const kind = KEYS[value.toLowerCase()]
  return STATS.find((stat) => stat === kind) ?? null
}

/** The star in the power of a card counts as 0. */
const isStat = (value: string) => value === '*' || isNumber(value) || parseStat(value) !== null

const isParity = (value: string) => ['even', 'odd'].includes(value.toLowerCase())

/** A number of colors, or "m" for all cards with several colors. */
export const isColorCount = (value: string) => /^(\d|m|multicolor|multicolored)$/i.test(value)

/** Returns letters in WUBRG order, an empty string for colorless, or null when invalid. */
export function parseColors(value: string): string | null {
  const lower = value.toLowerCase()
  const named = COLOR_NAMES[lower]
  if (named !== undefined) return named
  const letters = new Set(lower.toUpperCase())
  if (!letters.size || [...letters].some((letter) => !COLORS.includes(letter as never))) return null
  return COLORS.filter((color) => letters.has(color)).join('')
}

export function parseRarities(value: string): Rarity[] | null {
  const rarities = value
    .toLowerCase()
    .split(',')
    .map((part) => RARITY_LETTERS[part] ?? part)
  return rarities.every((rarity): rarity is Rarity => RARITIES.includes(rarity as Rarity)) ? rarities : null
}

/** Reads "ltr,ltc" as two sets. Every code has a letter, so "Warhammer 40,000" is not a list. */
export function parseSets(value: string): string[] {
  const sets = value.split(',')
  return sets.every((set) => /\p{L}/u.test(set)) ? sets : [value]
}

/** Finds "in:Trade" from before, when "in:" searched the own collections. The server still takes it that way. */
export const isOldCollection = ({ kind, value }: Term, sets: string[]): boolean =>
  kind === 'printed' &&
  sets.length > 0 &&
  !parseRarities(value) &&
  !parseSets(value.toLowerCase()).some((set) => sets.includes(set))

export function parseFormat(value: string): SearchFormat | null {
  const lower = value.toLowerCase()
  if (lower === 'edh') return 'commander'
  return Object.hasOwn(SEARCH_FORMAT_LABEL, lower) ? (lower as SearchFormat) : null
}

const joinAlternatives = (alternatives: Term[][]): string =>
  alternatives.map((terms) => terms.map(textOf).join(' ')).join(' or ')

const textOf = ({ kind, negated, alternatives, text }: Term): string =>
  kind === 'group' ? `${negated ? '-' : ''}(${joinAlternatives(alternatives)})` : text

function writeQuery(terms: Term[]): string {
  const [only, ...others] = terms
  // Brackets around everything say nothing.
  if (only?.kind === 'group' && !only.negated && !others.length) return joinAlternatives(only.alternatives)
  return terms.map(textOf).join(' ')
}

/** Finds only what matches both searches. */
export const joinQueries = (first: string, second: string): string =>
  writeQuery([...parseQuery(first), ...parseQuery(second)])

export type NewTerm = { operator?: Operator; value: string; negated?: boolean }
type WritableKind = keyof typeof SHORT_KEY

/** Replaces all non-negated terms of one kind and keeps the rest as typed. */
export const setTerms = (query: string, kind: WritableKind, terms: NewTerm[]): string =>
  addTerms(writeQuery(parseQuery(query).filter((term) => term.kind !== kind || term.negated)), kind, terms)

export function addTerms(query: string, kind: WritableKind, terms: NewTerm[]): string {
  const added = terms.map(({ operator = ':', value, negated }) => {
    const quoted = /[\s"()]/.test(value) ? `"${value.replace(/["\\]/g, '\\$&')}"` : value
    return `${negated ? '-' : ''}${SHORT_KEY[kind]}${operator}${quoted}`
  })
  return joinQueries(query, added.join(' '))
}

export const removeTerms = (query: string, terms: Pick<Term, 'start'>[]): string =>
  writeQuery(parseQuery(query).filter(({ start }) => !terms.some((term) => term.start === start)))

export const findTerms = (query: string, kind: TermKind): Term[] =>
  parseQuery(query).filter((term) => term.kind === kind && !term.negated && !term.problem)

export const findQueryProblem = (query: string, sets?: string[]): Message | undefined =>
  readTokens(query, sets).find(({ problem }) => problem)?.problem
