import { useDebouncedCallback } from '@mantine/hooks'
import { useEffect, useRef, useState } from 'react'

/** For a text field whose text is in the URL, which answers too late for fast typing and for the keyboards of phones. */
export function useDraft(value: string, onChange: (value: string) => void) {
  const [draft, setDraft] = useState(value)
  const lastSent = useRef(value)

  const send = (next: string) => {
    lastSent.current = next
    onChange(next)
  }
  const sendLater = useDebouncedCallback(send, 200)

  useEffect(() => {
    // Not every field sends the spaces at the ends, and the person may still be typing after one.
    if (value.trim() === lastSent.current.trim()) return
    lastSent.current = value
    sendLater.cancel()
    setDraft(value)
  }, [value, sendLater])

  return {
    draft,
    type(next: string) {
      setDraft(next)
      sendLater(next)
    },
    /** When the person leaves the field, so that what they do next already knows the text. */
    leave: () => sendLater.flush(),
    /** Without waiting for more. */
    set(next: string) {
      sendLater.cancel()
      setDraft(next)
      send(next)
    },
  }
}
