import { COLORS } from '../../../shared/api.ts'
import { needsCommander } from '../../../shared/deckRules.ts'
import type { DeckDetail, Section } from '../../../shared/decks.ts'

/** Finds only cards that the format and the colors of the commander allow, for example "f:commander id:rg". */
export function fitQuery({ format, list }: Pick<DeckDetail, 'format' | 'list'>, target: Section): string {
  if (!format) return ''
  const commanders = list.filter(({ section }) => section === 'commander')
  if (!needsCommander(format) || !commanders.length || target === 'commander') return `f:${format}`
  const colors = COLORS.filter((color) => commanders.some(({ colorIdentity }) => colorIdentity.includes(color)))
  return `f:${format} id:${colors.join('').toLowerCase() || 'c'}`
}
