import { ActionIcon } from '@mantine/core'
import { IconMinus, IconPlus, IconTrash } from '@tabler/icons-react'
import classes from './QuantityStepper.module.css'

type Props = { value: number; label: string; onChange: (value: number) => void }

export function QuantityStepper({ value, label, onChange }: Props) {
  const MinusIcon = value === 1 ? IconTrash : IconMinus
  return (
    <span className={classes.stepper}>
      <ActionIcon
        size="md"
        aria-label={value === 1 ? `${label} entfernen` : `${label}: eine weniger`}
        onClick={() => onChange(value - 1)}
      >
        <MinusIcon size={14} />
      </ActionIcon>
      <span className={`${classes.value} mono`}>{value}</span>
      <ActionIcon size="md" aria-label={`${label}: eine mehr`} onClick={() => onChange(value + 1)}>
        <IconPlus size={14} />
      </ActionIcon>
    </span>
  )
}
