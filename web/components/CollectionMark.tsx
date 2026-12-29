import type { CollectionColor } from '../../shared/collections.ts'
import classes from './CollectionMark.module.css'

/** The color of a collection. Its name stands beside it, so it says nothing to screen readers. */
export const CollectionMark = ({ color }: { color: CollectionColor }) => (
  <span className={classes.mark} data-color={color} />
)
