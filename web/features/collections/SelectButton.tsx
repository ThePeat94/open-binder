import { Box, Button } from '@mantine/core'
import { IconSquareCheck } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'
import { t } from './messages.tsx'
import type { Selection } from './useSelection.ts'

/** Does without holding a card what holding one does. */
export function SelectButton({ copies, start, stop }: Selection) {
  const button = useRef<HTMLButtonElement>(null)
  const isSelecting = copies !== null

  useEffect(() => {
    if (!isSelecting) return
    return () => {
      // The bar with the selected cards had the focus and is gone.
      if (document.activeElement === document.body) button.current?.focus({ preventScroll: true })
    }
  }, [isSelecting])

  return (
    <Button
      ref={button}
      size="xs"
      px={{ base: 8, sm: 10 }}
      variant={isSelecting ? 'default' : 'subtle'}
      color="gray"
      aria-label={t.selectCards}
      aria-pressed={isSelecting}
      onClick={isSelecting ? stop : start}
    >
      <IconSquareCheck size={20} />
      <Box component="span" visibleFrom="sm" ml={6}>
        {t.select}
      </Box>
    </Button>
  )
}
