import type { SetInfo } from '../../../shared/api.ts'
import classes from './SetProgress.module.css'

export function SetProgress({ set }: { set: SetInfo }) {
  return (
    <span className={classes.progress} data-complete={set.owned === set.cards || undefined}>
      <span className={classes.bar}>
        <span style={{ width: `${(set.owned / set.cards) * 100}%` }} />
      </span>
      <span className="mono">
        {set.owned} von {set.cards}
      </span>
    </span>
  )
}
