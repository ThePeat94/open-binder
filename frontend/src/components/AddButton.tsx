import { UnstyledButton } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import classes from './AddButton.module.css'

type Props = { label: string; onClick: () => void }

/** Adds one copy of the card beside it. */
export function AddButton({ label, onClick }: Props) {
  return (
    <UnstyledButton className={classes.add} aria-label={label} onClick={onClick}>
      <IconPlus size={20} stroke={2.2} aria-hidden />
    </UnstyledButton>
  )
}
