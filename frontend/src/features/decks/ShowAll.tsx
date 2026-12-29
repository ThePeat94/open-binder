import { UnstyledButton } from '@mantine/core'
import { t } from './messages.ts'
import classes from './ShowAll.module.css'

/** Opens and closes the rest of a list. */
export const ShowAll = ({ count, isOpen, onToggle }: { count: number; isOpen: boolean; onToggle: () => void }) => (
  <UnstyledButton className={classes.more} aria-expanded={isOpen} onClick={onToggle}>
    {isOpen ? t.showFewer : t.showAll(count)}
  </UnstyledButton>
)
