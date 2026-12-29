import type { Color } from '../../../shared/api.ts'
import type { CollectionColor } from '../../../shared/collections.ts'

const FELT: Record<Color, CollectionColor> = { W: 'amber', U: 'blue', B: 'violet', R: 'red', G: 'green' }
const MAX_FELTS = 3

/** The felts below a deck, from left to right. With more colors than that it is golden, like the cards themselves. */
export function matColors(colors: Color[]): [CollectionColor, ...CollectionColor[]] {
  const [first, ...others] = colors.map((color) => FELT[color])
  if (!first) return ['gray']
  return colors.length > MAX_FELTS ? ['amber'] : [first, ...others]
}
