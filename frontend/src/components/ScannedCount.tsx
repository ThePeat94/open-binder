import { VisuallyHidden } from '@mantine/core'
import { totalsOf } from '../features/scan/rows.ts'
import { useSession } from '../features/scan/session.ts'
import { formatCards, formatCount } from '../format.ts'
import { t } from './messages.ts'
import classes from './ScannedCount.module.css'

/** Reminds of the scanned cards that are in no collection yet. */
export function ScannedCount() {
  const { cards } = totalsOf(useSession().rows)
  if (cards === 0) return null
  return (
    <span className={classes.count}>
      <span className="numbers" aria-hidden>
        {formatCount(cards)}
      </span>
      <VisuallyHidden>{t.stillToAdd(formatCards(cards))}</VisuallyHidden>
    </span>
  )
}
