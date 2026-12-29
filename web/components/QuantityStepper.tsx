import { ActionIcon, UnstyledButton } from '@mantine/core'
import { IconMinus, IconPlus, IconTrash } from '@tabler/icons-react'
import { useState } from 'react'
import { t } from './messages.ts'
import { QuantityInput } from './QuantityInput.tsx'
import classes from './QuantityStepper.module.css'

type Props = { value: number; label: string; onChange: (value: number) => void }

export function QuantityStepper({ value, label, onChange }: Props) {
  const [isTyping, setTyping] = useState(false)
  const MinusIcon = value === 1 ? IconTrash : IconMinus
  return (
    <span className={classes.stepper}>
      <ActionIcon
        size="md"
        aria-label={value === 1 ? t.remove(label) : t.oneLess(label)}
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
            if (next !== value) onChange(next)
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
      <ActionIcon size="md" aria-label={t.oneMore(label)} onClick={() => onChange(value + 1)}>
        <IconPlus size={14} />
      </ActionIcon>
    </span>
  )
}
