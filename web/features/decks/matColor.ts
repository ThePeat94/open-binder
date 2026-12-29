import type { Color } from '../../../shared/api.ts'
import type { CollectionColor } from '../../../shared/collections.ts'

const FELT: Record<Color, CollectionColor> = { W: 'amber', U: 'blue', B: 'violet', R: 'red', G: 'green' }

/** The felt below a deck. Decks with several colors share one. */
export function matColor([first, ...others]: Color[]): CollectionColor {
  if (!first) return 'gray'
  return others.length ? 'teal' : FELT[first]
}
