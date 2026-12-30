import { COLORS, FORMATS, type Format, RARITIES, type Rarity } from './api.ts'
import type { Message } from './messages.ts'

type TermKind =
  | 'name'
  | 'type'
  | 'text'
  | 'color'
  | 'identity'
  | 'mv'
  | 'rarity'
  | 'set'
  | 'format'
  | 'include'
  | 'is'
  | 'owned'
  | 'tag'
  | 'collection'
export type Operator = ':' | '=' | '<' | '>' | '<=' | '>='

export type Term = {
  kind: TermKind | 'unknown'
  operator: Operator
  value: string
  negated: boolean
  start: number
  end: number
  /** Where the value begins, so the search bar can color key and value differently. */
  valueStart: number
  problem?: Message
}

const KEYS: Record<string, TermKind> = {
  name: 'name',
  n: 'name',
  type: 'type',
  t: 'type',
  oracle: 'text',
  o: 'text',
  color: 'color',
  c: 'color',
  identity: 'identity',
  id: 'identity',
  ci: 'identity',
  mv: 'mv',
  cmc: 'mv',
  rarity: 'rarity',
  r: 'rarity',
  set: 'set',
  s: 'set',
  e: 'set',
  format: 'format',
  f: 'format',
  include: 'include',
  is: 'is',
  owned: 'owned',
  tag: 'tag',
  in: 'collection',
}

const SHORT_KEY: Record<TermKind, string> = {
  name: 'name',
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
  collection: 'in',
}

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
}

const RARITY_LETTERS: Record<string, Rarity> = { c: 'common', u: 'uncommon', r: 'rare', m: 'mythic' }

const TERM = /(-?)(?:([a-z]+)(<=|>=|[:=<>]))?("(?:\\.|[^"\\])*"?|[^\s"]+)/gi

export function parseQuery(query: string): Term[] {
  return [...query.matchAll(TERM)].map((match) => {
    const [whole, minus = '', key, operator, raw = ''] = match
    const start = match.index
    const kind = key ? (KEYS[key.toLowerCase()] ?? 'unknown') : 'name'
    const term: Term = {
      kind,
      operator: (operator as Operator | undefined) ?? ':',
      value: raw.startsWith('"') ? raw.replace(/^"|"$/g, '').replace(/\\(.)/g, '$1') : raw,
      negated: minus === '-',
      start,
      end: start + whole.length,
      valueStart: start + whole.length - raw.length,
    }
    const problem: Message | undefined = kind === 'unknown' ? { id: 'unknownField', key: key ?? '' } : findProblem(term)
    return problem ? { ...term, problem } : term
  })
}

function findProblem({ kind, value }: Term): Message | undefined {
  switch (kind) {
    case 'color':
    case 'identity':
      return parseColors(value) === null ? { id: 'notAColor', value } : undefined
    case 'mv':
      return Number.isNaN(Number(value)) ? { id: 'notAManaValue', value } : undefined
    case 'rarity':
      return parseRarities(value) === null ? { id: 'notARarity', value } : undefined
    case 'format':
      return parseFormat(value) === null ? { id: 'notAFormat', value } : undefined
    case 'owned':
      return Number.isNaN(Number(value)) ? { id: 'notAQuantity', value } : undefined
    case 'is':
      return value === 'owned' ? undefined : { id: 'onlyIsOwned' }
    case 'include':
      return value === 'extras' ? undefined : { id: 'onlyIncludeExtras' }
    default:
      return undefined
  }
}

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

export function parseFormat(value: string): Format | null {
  const lower = value.toLowerCase()
  if (lower === 'edh') return 'commander'
  return FORMATS.find((format) => format === lower) ?? null
}

export type NewTerm = { operator?: Operator; value: string; negated?: boolean }

/** Replaces all non-negated terms of one kind (for `is` also the negated ones) and keeps the rest as typed. */
export function setTerms(query: string, kind: TermKind, terms: NewTerm[]): string {
  let rest = query
  for (const term of parseQuery(query).reverse()) {
    if (term.kind === kind && (kind === 'is' || !term.negated))
      rest = `${rest.slice(0, term.start)}${rest.slice(term.end)}`
  }
  return addTerms(rest, kind, terms)
}

export function addTerms(query: string, kind: TermKind, terms: NewTerm[]): string {
  const added = terms.map(({ operator = ':', value, negated }) => {
    const quoted = /[\s"]/.test(value) ? `"${value.replace(/["\\]/g, '\\$&')}"` : value
    return `${negated ? '-' : ''}${SHORT_KEY[kind]}${operator}${quoted}`
  })
  return [query.replace(/\s+/g, ' ').trim(), ...added].filter(Boolean).join(' ')
}

export function findTerms(query: string, kind: TermKind): Term[] {
  return parseQuery(query).filter((term) => term.kind === kind && !term.negated && !term.problem)
}
