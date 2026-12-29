import type { SetInfo } from '../../../shared/api.ts'
import classes from './SetProgress.module.css'

/** How full a set is, as a bar. The numbers stand beside it as text. */
export function SetProgress({ set }: { set: SetInfo }) {
  return (
    <span className={classes.bar} data-complete={set.owned === set.cards || undefined}>
      <span style={{ width: `${(set.owned / set.cards) * 100}%` }} />
    </span>
  )
}
