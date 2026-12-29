import { TextInput } from '@mantine/core'
import { useDebouncedCallback } from '@mantine/hooks'
import { useEffect, useRef, useState } from 'react'
import { t } from './messages.ts'

type Props = { value: string; onChange: (value: string) => void }

export function RulesTextFilter({ value, onChange }: Props) {
  const [draft, setDraft] = useState(value)
  const lastSent = useRef(value)
  useEffect(() => {
    if (value === lastSent.current) return
    lastSent.current = value
    setDraft(value)
  }, [value])
  const send = useDebouncedCallback((next: string) => {
    lastSent.current = next
    onChange(next)
  }, 300)

  return (
    <TextInput
      label={t.rulesText}
      placeholder={t.rulesTextExample}
      value={draft}
      onChange={(event) => {
        const next = event.currentTarget.value.replaceAll('"', '')
        setDraft(next)
        send(next.trim())
      }}
    />
  )
}
