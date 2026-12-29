import type { CSSProperties, ReactNode } from 'react'
import type { Cover } from '../../shared/api.ts'
import type { CollectionColor } from '../../shared/collections.ts'
import { CoverArt } from './CoverArt.tsx'
import classes from './Mat.module.css'

type Props = {
  color: CollectionColor
  /** More colors, which the felt fades into from left to right. */
  others?: CollectionColor[]
  /** Its art covers the right side and fades into the felt. */
  cover?: Cover | null
  children: ReactNode
}

/** A playmat of felt with a stitched border, the first thing on a page. */
export function Mat({ color, others = [], cover, children }: Props) {
  return (
    <section className={classes.mat} data-color={color}>
      {others.map((other, index) => (
        <div key={other} className={classes.blend} data-color={other} style={{ '--index': index } as CSSProperties} />
      ))}
      {cover?.image && (
        <div className={classes.art}>
          <CoverArt cover={cover} />
        </div>
      )}
      {children}
    </section>
  )
}
