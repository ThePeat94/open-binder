import type { ReactNode } from 'react'
import classes from './DialogActions.module.css'

export const DialogActions = ({ children }: { children: ReactNode }) => (
  <div className={classes.actions}>{children}</div>
)
