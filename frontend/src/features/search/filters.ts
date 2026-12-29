import { COLORS, type Color, type Format, type Rarity } from '../../shared/api.ts'
import type { CardType } from '../../shared/decks.ts'
import {
  findTerms,
  parseColors,
  parseFormat,
  parseQuery,
  parseRarities,
  setTerms,
  type Term,
} from '../../shared/query.ts'

export const MV_MAX = 10

export type ColorMode = 'includes' | 'exactly' | 'commander'

type ColorFilter = { colors: Color[]; colorless: boolean; mode: ColorMode }

export function readColors(query: string): ColorFilter {
  const identity = findTerms(query, 'identity')[0]
  const term = identity ?? findTerms(query, 'color')[0]
  const letters = term ? (parseColors(term.value) ?? '') : ''
  return {
    colors: COLORS.filter((color) => letters.includes(color)),
    colorless: term !== undefined && letters === '',
    mode: identity ? 'commander' : term?.operator === '=' ? 'exactly' : 'includes',
  }
}

export function writeColors(query: string, { colors, colorless, mode }: ColorFilter): string {
  const cleared = setTerms(setTerms(query, 'color', []), 'identity', [])
  const value = colorless ? 'c' : colors.join('').toLowerCase()
  if (!value) return cleared
  if (mode === 'commander') return setTerms(cleared, 'identity', [{ value }])
  return setTerms(cleared, 'color', [{ operator: mode === 'exactly' ? '=' : ':', value }])
}

export function readManaValue(query: string): [number, number] {
  let min = 0
  let max = MV_MAX
  for (const { operator, value } of findTerms(query, 'mv')) {
    const number = Number(value)
    if (operator === '>=' || operator === '=' || operator === ':') min = Math.max(min, number)
    if (operator === '>') min = Math.max(min, number + 1)
    if (operator === '<=' || operator === '=' || operator === ':') max = Math.min(max, number)
    if (operator === '<') max = Math.min(max, number - 1)
  }
  return [Math.min(min, MV_MAX), Math.max(max, 0)]
}

export function writeManaValue(query: string, [min, max]: [number, number]): string {
  if (min === max && max < MV_MAX) return setTerms(query, 'mv', [{ operator: '=', value: String(min) }])
  return setTerms(query, 'mv', [
    ...(min > 0 ? [{ operator: '>=' as const, value: String(min) }] : []),
    ...(max < MV_MAX ? [{ operator: '<=' as const, value: String(max) }] : []),
  ])
}

export const readRarities = (query: string): Rarity[] =>
  findTerms(query, 'rarity').flatMap((term) => parseRarities(term.value) ?? [])

export const writeRarities = (query: string, rarities: Rarity[]) =>
  setTerms(query, 'rarity', rarities.length ? [{ value: rarities.join(',') }] : [])

/** The most common ones first. */
export const MAIN_TYPES = [
  'creature',
  'instant',
  'sorcery',
  'artifact',
  'enchantment',
  'land',
  'planeswalker',
  'battle',
] as const satisfies CardType[]
type MainType = (typeof MAIN_TYPES)[number]

type TypeFilter = {
  /** The card has one of these. */
  main: MainType[]
  /** And all of these, for example "Goblin" and "Legendary". */
  more: string[]
}

export function readTypes(query: string): TypeFilter {
  const values = findTerms(query, 'type').map(({ value }) => value)
  const asMain = (value: string) => value.toLowerCase().split(',') as MainType[]
  const position = values.findIndex((value) => asMain(value).every((type) => MAIN_TYPES.includes(type)))
  return { main: asMain(values[position] ?? '').filter(Boolean), more: values.filter((_, index) => index !== position) }
}

export const writeTypes = (query: string, { main, more }: TypeFilter) =>
  setTerms(
    query,
    'type',
    [main.join(','), ...more].filter(Boolean).map((value) => ({ value })),
  )

export const readFormat = (query: string): Format | null => {
  const term = findTerms(query, 'format')[0]
  return term ? parseFormat(term.value) : null
}

export type Ownership = 'all' | 'owned' | 'missing'

export function readOwnership(query: string): Ownership {
  const term = parseQuery(query).find(({ kind, problem }) => kind === 'is' && !problem)
  if (!term) return 'all'
  return term.negated ? 'missing' : 'owned'
}

export const writeOwnership = (query: string, ownership: Ownership) =>
  setTerms(query, 'is', ownership === 'all' ? [] : [{ value: 'owned', negated: ownership === 'missing' }])

/** For the mark on the button of the filters. It also counts a filter with a problem, which `listFilters` leaves out. */
export const hasFilters = (query: string): boolean => parseQuery(query).some(({ kind }) => kind !== 'name')

/** Names stay in the search field, and everything else has a label of its own above the results. */
export const listFilters = (query: string): Term[] =>
  parseQuery(query).filter(({ kind, negated, problem }) => !problem && (kind !== 'name' || negated))

export const removeTerms = (query: string, terms: Pick<Term, 'start' | 'end'>[]) =>
  terms
    .toSorted((a, b) => b.start - a.start)
    .reduce((rest, { start, end }) => rest.slice(0, start) + rest.slice(end), query)
    .replace(/\s+/g, ' ')
    .trim()

export const clearFilters = (query: string) => removeTerms(query, listFilters(query))
