import { COLORS, type Color, FORMATS, type Format, type Rarity } from '../../shared/api.ts'
import type { CardType } from '../../shared/decks.ts'
import {
  addTerms,
  findTerms,
  isColorCount,
  isNumber,
  type NewTerm,
  parseColors,
  parseFormat,
  parseQuery,
  parseRarities,
  parseSets,
  removeTerms,
  type Term,
} from '../../shared/query.ts'

export const MV_MAX = 10

export type ColorMode = 'includes' | 'exactly' | 'commander'

type ColorFilter = { colors: Color[]; colorless: boolean; mode: ColorMode }

/** What the filter for colors can show and change. The other terms stay as typed. */
const colorTerms = (query: string): Term[] =>
  [
    ...findTerms(query, 'identity').filter(({ operator }) => operator === ':' || operator === '<='),
    ...findTerms(query, 'color').filter(({ operator }) => operator === ':' || operator === '>=' || operator === '='),
  ].filter(({ value }) => !isColorCount(value))

export function readColors(query: string): ColorFilter {
  const [term] = colorTerms(query)
  const letters = term ? (parseColors(term.value) ?? '') : ''
  return {
    colors: COLORS.filter((color) => letters.includes(color)),
    colorless: term !== undefined && letters === '',
    mode: term?.kind === 'identity' ? 'commander' : term?.operator === '=' ? 'exactly' : 'includes',
  }
}

export function writeColors(query: string, { colors, colorless, mode }: ColorFilter): string {
  const cleared = removeTerms(query, colorTerms(query))
  const value = colorless ? 'c' : colors.join('').toLowerCase()
  if (!value) return cleared
  if (mode === 'commander') return addTerms(cleared, 'identity', [{ value }])
  return addTerms(cleared, 'color', [{ operator: mode === 'exactly' ? '=' : ':', value }])
}

const manaValueTerms = (query: string) =>
  findTerms(query, 'mv').filter(({ operator, value }) => operator !== '!=' && isNumber(value))

export function readManaValue(query: string): [number, number] {
  let min = 0
  let max = MV_MAX
  for (const { operator, value } of manaValueTerms(query)) {
    const number = Number(value)
    if (operator === '>=' || operator === '=' || operator === ':') min = Math.max(min, number)
    if (operator === '>') min = Math.max(min, number + 1)
    if (operator === '<=' || operator === '=' || operator === ':') max = Math.min(max, number)
    if (operator === '<') max = Math.min(max, number - 1)
  }
  return [Math.min(min, MV_MAX), Math.max(max, 0)]
}

export function writeManaValue(query: string, [min, max]: [number, number]): string {
  const cleared = removeTerms(query, manaValueTerms(query))
  if (min === max && max < MV_MAX) return addTerms(cleared, 'mv', [{ operator: '=', value: String(min) }])
  return addTerms(cleared, 'mv', [
    ...(min > 0 ? [{ operator: '>=' as const, value: String(min) }] : []),
    ...(max < MV_MAX ? [{ operator: '<=' as const, value: String(max) }] : []),
  ])
}

/** The filters that choose from a list. Each one shows only cards with the chosen values, or only cards without them. */
export type ListKind = 'type' | 'rarity' | 'set' | 'collection' | 'tag'

/** What such a filter can show and change. The other terms of its kind stay as typed. */
export function listTerms(query: string, kind: ListKind): Term[] {
  const terms = parseQuery(query).filter(
    (term) => term.kind === kind && !term.problem && (term.operator === ':' || term.operator === '='),
  )
  const wanted = terms.filter(({ negated }) => !negated)
  if (!wanted.length) return terms
  // The filter means one set or another, but a second term means both at once.
  return kind === 'set' ? wanted.slice(0, 1) : wanted
}

export const writeList = (query: string, kind: ListKind, terms: NewTerm[], negated: boolean) =>
  addTerms(
    removeTerms(query, listTerms(query, kind)),
    kind,
    terms.map((term) => ({ ...term, negated })),
  )

export const readRarities = (query: string): Rarity[] =>
  listTerms(query, 'rarity').flatMap((term) => parseRarities(term.value) ?? [])

export const writeRarities = (query: string, rarities: Rarity[], negated: boolean) =>
  writeList(query, 'rarity', rarities.length ? [{ value: rarities.join(',') }] : [], negated)

export type Choice = Required<Pick<NewTerm, 'operator' | 'value'>>

/** What stays chosen keeps the operator that somebody typed. */
export const choose = (chosen: Choice[], values: string[]): Choice[] =>
  values.map((value) => chosen.find((choice) => choice.value === value) ?? { operator: '=', value })

export const readSets = (query: string): Choice[] =>
  listTerms(query, 'set').flatMap(({ operator, value }) =>
    parseSets(value.toLowerCase()).map((set) => ({ operator, value: set })),
  )

/** The one term for several sets has one operator, and only ":" also finds a part of a name. */
export function writeSets(query: string, sets: Choice[], negated: boolean, codes: string[]): string {
  if (negated || sets.length < 2) return writeList(query, 'set', sets, negated)
  const operator = sets.every(({ value }) => codes.includes(value)) ? '=' : ':'
  return writeList(query, 'set', [{ operator, value: sets.map(({ value }) => value).join(',') }], negated)
}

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
  const terms = listTerms(query, 'type')
  const asMain = ({ value }: Term) => value.toLowerCase().split(',') as MainType[]
  const main = terms.filter((term) => asMain(term).every((type) => MAIN_TYPES.includes(type)))
  // -t:creature -t:land leaves out both like -t:creature,land, but t:creature t:land asks for a card that is both.
  const shown = main.filter(({ negated }, index) => negated || index === 0)
  return { main: shown.flatMap(asMain), more: terms.filter((term) => !shown.includes(term)).map(({ value }) => value) }
}

export const writeTypes = (query: string, { main, more }: TypeFilter, negated: boolean) =>
  writeList(
    query,
    'type',
    [main.join(','), ...more].filter(Boolean).map((value) => ({ value })),
    negated,
  )

const formatOf = ({ value }: Term): Format | null => FORMATS.find((format) => format === parseFormat(value)) ?? null
const formatTerms = (query: string) => findTerms(query, 'format').filter(formatOf)

export const readFormat = (query: string): Format | null => formatTerms(query).map(formatOf)[0] ?? null

export const writeFormat = (query: string, format: string | null) =>
  addTerms(removeTerms(query, formatTerms(query)), 'format', format ? [{ value: format }] : [])

export type Ownership = 'all' | 'owned' | 'missing'

const isOwnership = ({ kind, value }: Term) => kind === 'is' && value.toLowerCase() === 'owned'

export function readOwnership(query: string): Ownership {
  const term = parseQuery(query).find(isOwnership)
  if (!term) return 'all'
  return term.negated ? 'missing' : 'owned'
}

export const writeOwnership = (query: string, ownership: Ownership) =>
  addTerms(
    removeTerms(query, parseQuery(query).filter(isOwnership)),
    'is',
    ownership === 'all' ? [] : [{ value: 'owned', negated: ownership === 'missing' }],
  )

const isNamed = ({ kind, negated, alternatives }: Term): boolean =>
  !negated && (kind === 'name' || kind === 'exact' || (kind === 'group' && alternatives.flat().every(isNamed)))

/** The server leaves out what has a problem. */
export const hasEffect = ({ kind, problem, alternatives }: Term): boolean =>
  kind === 'group' ? alternatives.flat().some(hasEffect) : !problem

/** For the mark on the button of the filters. It also counts a filter with a problem, which `listFilters` leaves out. */
export const hasFilters = (query: string): boolean => parseQuery(query).some((term) => !isNamed(term))

/** Names stay in the search field, and everything else has a label of its own above the results. */
export const listFilters = (query: string): Term[] =>
  parseQuery(query).filter((term) => hasEffect(term) && !isNamed(term))

export const clearFilters = (query: string) => removeTerms(query, listFilters(query))
