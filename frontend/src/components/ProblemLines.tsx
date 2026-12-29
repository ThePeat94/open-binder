import type { ReactNode } from 'react'
import classes from './ProblemLines.module.css'

/** Lines of an imported list that need a look. */
export const ProblemLines = ({ children }: { children: ReactNode }) => <ul className={classes.problems}>{children}</ul>

type Props = { line: number; text: string; message: string; isSolved: boolean; children?: ReactNode }

export const ProblemLine = ({ line, text, message, isSolved, children }: Props) => (
  <li>
    <span className={`${classes.line} numbers`}>{line}</span>
    <span className={classes.text}>
      <strong>{text}</strong>
      <span className={isSolved ? classes.solved : classes.message}>{message}</span>
    </span>
    {children}
  </li>
)
