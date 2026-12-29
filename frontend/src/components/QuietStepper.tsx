import { ActionIcon, UnstyledButton } from '@mantine/core'
import { IconMinus, IconPlus, IconTrash } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { t } from './messages.ts'
import { QuantityInput } from './QuantityInput.tsx'
import classes from './QuietStepper.module.css'

type Props = {
  value: number
  label: string
  /** Places the buttons in the row. */
  stepsClassName?: string
  onChange: (value: number) => void
}

/**
 * For long lists: only the number is always visible. The buttons appear when the mouse is over the row, when the number
 * has the focus, and after a tap on the number. Clicking the number, or tapping it again, is for typing.
 */
export function QuietStepper({ value, label, stepsClassName = '', onChange }: Props) {
  const [isTyping, setTyping] = useState(false)
  const [isOpen, setOpen] = useState(false)
  const steps = useRef<HTMLSpanElement>(null)
  const wantsFocus = useRef(false)
  const MinusIcon = value === 1 ? IconTrash : IconMinus

  useEffect(() => {
    if (!isOpen) return
    const closeOutside = ({ target }: PointerEvent) => {
      if (!steps.current?.parentElement?.contains(target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [isOpen])

  return (
    <>
      {isTyping ? (
        <QuantityInput
          className={`${classes.number} numbers`}
          label={t.quantity(label)}
          value={value}
          onDone={(next, isByKey) => {
            wantsFocus.current = isByKey
            setTyping(false)
            if (next !== value) onChange(next)
          }}
        />
      ) : (
        <UnstyledButton
          ref={(button) => {
            if (button && wantsFocus.current) button.focus()
            wantsFocus.current = false
          }}
          className={`${classes.number} numbers`}
          aria-label={t.enterQuantity(label, value)}
          onClick={({ nativeEvent }) => {
            const isTap = nativeEvent instanceof PointerEvent && nativeEvent.pointerType === 'touch'
            if (isTap && !isOpen) setOpen(true)
            else setTyping(true)
          }}
          onKeyDown={(event) => {
            if (event.key !== '+' && event.key !== '-') return
            event.preventDefault()
            onChange(event.key === '+' ? value + 1 : value - 1)
          }}
        >
          {value}
        </UnstyledButton>
      )}
      <span ref={steps} className={`${classes.steps} ${stepsClassName}`} data-open={isOpen || isTyping || undefined}>
        <ActionIcon
          size="md"
          aria-label={value === 1 ? t.remove(label) : t.oneLess(label)}
          onClick={() => onChange(value - 1)}
        >
          <MinusIcon size={15} />
        </ActionIcon>
        <ActionIcon size="md" aria-label={t.oneMore(label)} onClick={() => onChange(value + 1)}>
          <IconPlus size={15} />
        </ActionIcon>
      </span>
    </>
  )
}
