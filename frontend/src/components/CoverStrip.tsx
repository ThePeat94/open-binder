import type { Cover } from '../shared/api.ts'
import { CoverArt } from './CoverArt.tsx'
import classes from './CoverStrip.module.css'

/** Several covers next to each other. Fills its container. */
export const CoverStrip = ({ covers }: { covers: Cover[] }) => (
  <span className={classes.strip}>
    {covers.map((cover) => (
      <span key={cover.cardId} className={classes.slice}>
        <span className={classes.art}>
          <CoverArt cover={cover} />
        </span>
      </span>
    ))}
  </span>
)
