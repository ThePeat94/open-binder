import { formatCards } from '../../format.ts'
import type { EntrySort } from '../../shared/collections.ts'
import { describeGroup, markColor } from './describeGroup.ts'
import classes from './GroupLabel.module.css'
import type { EntryGroup } from './groups.ts'

/** What the cards of a group have in common, and how many there are. */
export function GroupLabel({ sort, group }: { sort: EntrySort; group: EntryGroup }) {
  const color = markColor(sort, group.key ?? '')
  return (
    <span className={classes.label}>
      {color && <span className={classes.mark} style={{ background: color }} />}
      <span className={classes.name}>{describeGroup(sort, group)}</span>
      <span className={`${classes.cards} numbers`}>{formatCards(group.cards)}</span>
    </span>
  )
}
