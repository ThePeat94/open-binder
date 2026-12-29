import type { ReactNode } from 'react'
import type { Cover } from '../../shared/api.ts'
import type { CollectionColor } from '../../shared/collections.ts'
import { CoverArt } from './CoverArt.tsx'
import classes from './Mat.module.css'

type Props = {
  color: CollectionColor
  /** Its art covers the right side and fades into the felt. */
  cover?: Cover | null
  children: ReactNode
}

/** A playmat of felt with a stitched border, the first thing on a page. */
export function Mat({ color, cover, children }: Props) {
  return (
    <section className={classes.mat} data-color={color}>
      {cover?.image && (
        <div className={classes.art}>
          <CoverArt cover={cover} />
        </div>
      )}
      {children}
    </section>
  )
}
