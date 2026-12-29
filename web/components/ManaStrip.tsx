import type { Color } from '../../shared/api.ts'
import { COLOR_LABEL } from '../format.ts'
import classes from './ManaStrip.module.css'

/** The colors of a deck as one line. */
export function ManaStrip({ colors }: { colors: Color[] }) {
  return (
    <span className={classes.strip} role="img" aria-label={colors.map((color) => COLOR_LABEL[color]).join(', ')}>
      {colors.length ? (
        colors.map((color) => <i key={color} style={{ background: `var(--mana-${color.toLowerCase()})` }} />)
      ) : (
        <i style={{ background: 'var(--mana-none)' }} />
      )}
    </span>
  )
}
