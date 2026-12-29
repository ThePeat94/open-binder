import { CollectionMark } from '../../components/CollectionMark.tsx'
import { collectionName } from '../../format.ts'
import classes from './CollectionLabel.module.css'
import type { ListedEntry } from './groups.ts'

type Props = { entry: ListedEntry; className?: string | undefined }

export const CollectionLabel = ({ entry, className = '' }: Props) => (
  <span className={`${classes.label} ${className}`}>
    <CollectionMark color={entry.collectionColor} />
    <span className={classes.name}>{collectionName({ id: entry.collectionId, name: entry.collectionName })}</span>
  </span>
)
