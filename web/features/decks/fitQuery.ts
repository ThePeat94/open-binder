import { COLORS, type Format } from '../../../shared/api.ts'
import { needsCommander } from '../../../shared/deckRules.ts'
import type { DeckDetail, Section } from '../../../shared/decks.ts'

/** Finds the cards that can lead a deck of this format. */
export function commanderQuery(format: Format | null): string {
  if (format === 'oathbreaker') return 't:planeswalker'
  return format === 'paupercommander' ? 't:creature r:uncommon' : 't:legendary t:creature'
}

/** Finds only cards that the format and the colors of the commander allow, for example "f:commander id:rg". */
export function fitQuery({ format, list }: Pick<DeckDetail, 'format' | 'list'>, target: Section): string {
  // In Pauper Commander the commander is the one card that does not have to be a common.
  if (!format || (format === 'paupercommander' && target === 'commander')) return ''
  const commanders = list.filter(({ section }) => section === 'commander')
  if (!needsCommander(format) || !commanders.length || target === 'commander') return `f:${format}`
  const colors = COLORS.filter((color) => commanders.some(({ colorIdentity }) => colorIdentity.includes(color)))
  return `f:${format} id:${colors.join('').toLowerCase() || 'c'}`
}
