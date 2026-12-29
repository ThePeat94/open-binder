import { Link } from '@tanstack/react-router'
import type { SetInfo } from '../../../shared/api.ts'
import { CoverArt } from '../../components/CoverArt.tsx'
import { formatShare } from '../../format.ts'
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
        <span>{t.progress(set.owned, set.cards)}</span>
        <span>{formatShare((set.owned / set.cards) * 100)}</span>
      </span>
    </Link>
  )
}
