import type { Collection } from '../../../shared/collections.ts'
import { CoverArt } from '../../components/CoverArt.tsx'
import classes from './CoverStrip.module.css'

const COVERS = 5

/** The covers of several collections next to each other. Fills its container. */
export function CoverStrip({ collections }: { collections: Collection[] }) {
  const covers = collections.flatMap(({ id, cover }) => (cover ? [{ id, cover }] : []))
  return (
    <span className={classes.strip}>
      {covers.slice(0, COVERS).map(({ id, cover }) => (
        <span key={id} className={classes.slice}>
          <span className={classes.art}>
            <CoverArt cover={cover} />
          </span>
        </span>
      ))}
    </span>
  )
}
