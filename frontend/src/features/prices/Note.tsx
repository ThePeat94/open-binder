import type { ReactNode } from 'react'
import classes from './Note.module.css'

/** A quiet explanation below a chart or a button. */
export function Note({ children }: { children: ReactNode }) {
  return <p className={classes.note}>{children}</p>
}
