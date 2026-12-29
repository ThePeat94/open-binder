import type { ReactNode } from 'react'
import classes from './Intro.module.css'
import { Logo } from './Logo.tsx'
import { Mat } from './Mat.tsx'

/** The start of a page about the app itself. */
export function Intro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Mat color="teal">
      <div className={classes.intro}>
        <Logo size={64} />
        <h1>{title}</h1>
        {children}
      </div>
    </Mat>
  )
}
