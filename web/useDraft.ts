import { useDebouncedCallback } from '@mantine/hooks'
import { useEffect, useRef, useState } from 'react'

/** For a text field whose text is in the URL, which answers too late for fast typing and for the keyboards of phones. */
export function useDraft(value: string, onChange: (value: string) => void) {
  const [draft, setDraft] = useState(value)
  const lastSent = useRef(value)

  useEffect(() => {
    if (value === lastSent.current) return
    lastSent.current = value
    setDraft(value)
  }, [value])

  const send = (next: string) => {
    lastSent.current = next
    onChange(next)
  }
  const sendLater = useDebouncedCallback(send, 200)

  return {
    draft,
    type(next: string) {
      setDraft(next)
      sendLater(next)
    },
    /** Without waiting for more. */
    set(next: string) {
      sendLater.cancel()
      setDraft(next)
      send(next)
    },
  }
}
