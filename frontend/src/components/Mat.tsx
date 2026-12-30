import type { CSSProperties, ReactNode } from 'react'
import type { Cover } from '../shared/api.ts'
import type { CollectionColor } from '../shared/collections.ts'
import { CoverArt } from './CoverArt.tsx'
import { CoverStrip } from './CoverStrip.tsx'
import classes from './Mat.module.css'
import { t } from './messages.ts'

type Props = {
  color: CollectionColor
  /** More colors, which the felt fades into from left to right. */
  others?: CollectionColor[]
  /** Their art fades into the felt before the text begins. */
  covers?: (Cover | null)[]
  children: ReactNode
}

/** A playmat of felt with a stitched border, the first thing on a page. */
export function Mat({ color, others = [], covers = [], children }: Props) {
  const shown = covers.flatMap((cover) => (cover?.image ? [cover] : []))
  const [first] = shown
  const artists = [...new Set(shown.flatMap(({ artist }) => artist ?? []))]
  return (
    <section className={classes.mat} data-color={color}>
      {others.map((other, index) => (
        <div key={other} className={classes.blend} data-color={other} style={{ '--index': index } as CSSProperties} />
      ))}
      {first && (
        <div className={classes.art}>
          {shown.length > 1 ? <CoverStrip covers={shown} /> : <CoverArt cover={first} />}
        </div>
      )}
      {children}
      {artists.length > 0 && (
        <small className={classes.artists} data-several={artists.length > 1 || undefined}>
          {t.artBy(artists.join(', '))}
        </small>
      )}
    </section>
  )
}
