import { Link } from '@tanstack/react-router'
import type { SetInfo } from '../../../shared/api.ts'
import { CoverArt } from '../../components/CoverArt.tsx'
import { formatCount } from '../../format.ts'
import { t } from './messages.ts'
import { SetProgress } from './SetProgress.tsx'
import classes from './SetTile.module.css'

/** A set that has cards in the collection. */
export function SetTile({ set }: { set: SetInfo }) {
  return (
    <Link className={classes.tile} to="/sets/$code" params={{ code: set.code }}>
      <span className={classes.art}>
        <CoverArt cover={set.cover} />
      </span>
      <SetProgress set={set} />
      <span className={classes.name}>{set.name}</span>
      <span className={classes.details}>
        <strong>{formatCount(set.owned)}</strong> {t.ofCards(formatCount(set.cards))}
      </span>
    </Link>
  )
}
