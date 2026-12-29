import { ActionIcon, UnstyledButton } from '@mantine/core'
import { IconMinus, IconPlus, IconTrash } from '@tabler/icons-react'
import { useState } from 'react'
import { t } from './messages.ts'
import classes from './QuantityStepper.module.css'

type Props = { value: number; label: string; onChange: (value: number) => void }

export function QuantityStepper({ value, label, onChange }: Props) {
  const [typing, setTyping] = useState(false)
  const MinusIcon = value === 1 ? IconTrash : IconMinus
  const commit = (typed: string) => {
    setTyping(false)
    if (typed !== '' && Number(typed) !== value) onChange(Number(typed))
  }
  return (
    <span className={classes.stepper}>
      <ActionIcon
        size="md"
        aria-label={value === 1 ? t.remove(label) : t.oneLess(label)}
        onClick={() => onChange(value - 1)}
      >
        <MinusIcon size={14} />
      </ActionIcon>
      {typing ? (
        <input
          ref={(input) => input?.select()}
          className={`${classes.value} numbers`}
          aria-label={t.quantity(label)}
          inputMode="numeric"
          maxLength={3}
          defaultValue={value}
          onInput={({ currentTarget }) => {
            currentTarget.value = currentTarget.value.replace(/\D/g, '')
          }}
          onBlur={({ currentTarget }) => commit(currentTarget.value)}
          onKeyDown={({ key, currentTarget }) => {
            if (key === 'Escape') currentTarget.value = ''
            if (key === 'Escape' || key === 'Enter') currentTarget.blur()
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
