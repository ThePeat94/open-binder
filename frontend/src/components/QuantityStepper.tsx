import { ActionIcon, UnstyledButton } from '@mantine/core'
import { IconMinus, IconPlus, IconTrash } from '@tabler/icons-react'
import { useState } from 'react'
import { t } from './messages.ts'
import { QuantityInput } from './QuantityInput.tsx'
import classes from './QuantityStepper.module.css'

type Props = {
  value: number
  label: string
  /** For choosing a number from 1 to this, where nothing can be removed. */
  max?: number
  onChange: (value: number) => void
}

export function QuantityStepper({ value, label, max, onChange }: Props) {
  const [isTyping, setTyping] = useState(false)
  const isRemoving = value === 1 && max === undefined
  const MinusIcon = isRemoving ? IconTrash : IconMinus
  return (
    <span className={classes.stepper}>
      <ActionIcon
        size="md"
        aria-label={isRemoving ? t.remove(label) : t.oneLess(label)}
        disabled={value === 1 && !isRemoving}
        onClick={() => onChange(value - 1)}
      >
        <MinusIcon size={14} />
      </ActionIcon>
      {isTyping ? (
        <QuantityInput
          className={`${classes.value} numbers`}
          label={t.quantity(label)}
          value={value}
          onDone={(next) => {
            setTyping(false)
            const wanted = max === undefined ? next : Math.min(Math.max(next, 1), max)
            if (wanted !== value) onChange(wanted)
          }}
        />
      ) : (
        <UnstyledButton
          className={`${classes.value} numbers`}
          aria-label={t.enterQuantity(label, value)}
          onClick={() => setTyping(true)}
        >
          {value}
        </UnstyledButton>
      )}
      <ActionIcon size="md" aria-label={t.oneMore(label)} disabled={value === max} onClick={() => onChange(value + 1)}>
        <IconPlus size={14} />
      </ActionIcon>
    </span>
  )
}
