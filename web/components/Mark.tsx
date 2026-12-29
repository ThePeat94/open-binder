import { IconCheck } from '@tabler/icons-react'
import classes from './Mark.module.css'

/** Shows if a card is selected. The element around it tells this to screen readers. */
export const Mark = ({ isSet }: { isSet: boolean }) => (
  <span className={classes.mark} data-set={isSet || undefined} aria-hidden>
    {isSet && <IconCheck size={18} stroke={3} />}
  </span>
)
