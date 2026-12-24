import { UnstyledButton } from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react'
import { ValueHistory } from '../prices/ValueHistory.tsx'
import classes from './CollectionValue.module.css'
import { t } from './messages.tsx'

/** Closed until the user wants it, because the page is about the cards. */
export function CollectionValue({ collection }: { collection: number | undefined }) {
  const [open, setOpen] = useLocalStorage({
    key: 'value-history-open',
    defaultValue: false,
    getInitialValueInEffect: false,
  })
  const Icon = open ? IconChevronDown : IconChevronRight
  return (
    <section className={classes.value}>
      <UnstyledButton className={classes.toggle} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon size={18} aria-hidden />
        {t.valueOverTime}
      </UnstyledButton>
      {open && (
        <div className={classes.content}>
          <ValueHistory collection={collection} height={160} />
        </div>
      )}
    </section>
  )
}
