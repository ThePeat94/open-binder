import type { Color } from '../../shared/api.ts'
import classes from './ManaDots.module.css'

/** A small ring in the colors of a deck. The name of the deck stands beside it, so it says nothing to screen readers. */
export function ManaDots({ colors }: { colors: Color[] }) {
  const parts = colors.length ? colors.map((color) => `var(--mana-${color.toLowerCase()})`) : ['var(--mana-none)']
  const sweep = 360 / parts.length
  const stops = parts.map((color, index) => `${color} ${index * sweep}deg ${(index + 1) * sweep}deg`)
  return <span className={classes.dots} style={{ background: `conic-gradient(${stops.join(', ')})` }} />
}
