import type { ReactNode } from 'react'
import classes from './EmptySleeve.module.css'

type Props = {
  children: ReactNode
  below?: ReactNode
}

/** Takes the place of a card that is missing and shows it small and pale. */
export const EmptySleeve = ({ children, below }: Props) => (
  <span className={classes.sleeve}>
    <span className={classes.card}>{children}</span>
    {below}
  </span>
)
