import { COLORS, type Color, type Format, type Rarity } from '../../../shared/api.ts'
import { findTerms, parseColors, parseFormat, parseQuery, parseRarities, setTerms } from '../../../shared/query.ts'

export const MV_MAX = 10

export type ColorMode = 'includes' | 'exactly' | 'commander'

export type ColorFilter = { colors: Color[]; colorless: boolean; mode: ColorMode }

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
