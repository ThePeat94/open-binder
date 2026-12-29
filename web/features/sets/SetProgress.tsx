import type { SetInfo } from '../../../shared/api.ts'
import { t } from './messages.ts'
import classes from './SetProgress.module.css'

export function SetProgress({ set }: { set: SetInfo }) {
  return (
    <span className={classes.progress} data-complete={set.owned === set.cards || undefined}>
      <span className={classes.bar}>
        <span style={{ width: `${(set.owned / set.cards) * 100}%` }} />
      </span>
      <span className="numbers">{t.progress(set.owned, set.cards)}</span>
    </span>
  )
}
