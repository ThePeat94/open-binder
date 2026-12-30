import { useRef } from 'react'

type Props = {
  value: number
  label: string
  className?: string
  /** Gets the old number when nothing was typed. After Enter and Escape the focus has to go somewhere. */
  onDone: (value: number, isByKey: boolean) => void
}

export function QuantityInput({ value, label, className, onDone }: Props) {
  const isByKey = useRef(false)
  return (
    <input
      ref={(input) => input?.select()}
      className={className}
      aria-label={label}
      inputMode="numeric"
      maxLength={3}
      defaultValue={value}
      onInput={({ currentTarget }) => {
        currentTarget.value = currentTarget.value.replace(/\D/g, '')
      }}
      onBlur={({ currentTarget }) =>
        onDone(currentTarget.value === '' ? value : Number(currentTarget.value), isByKey.current)
      }
      onKeyDown={(event) => {
        const { key, currentTarget } = event
        if (key === 'Escape') currentTarget.value = ''
        if (key !== 'Escape' && key !== 'Enter') return
        // Enter would also click the button that gets the focus now.
        event.preventDefault()
        isByKey.current = true
        currentTarget.blur()
      }}
    />
  )
}
