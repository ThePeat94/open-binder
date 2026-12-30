import { useDocumentVisibility } from '@mantine/hooks'
import { useEffect, useRef } from 'react'
import type { ValueSound } from './choice.ts'
import { openPlayer, type Player } from './player.ts'

/** For whoever does not look at the screen while scanning. Like the camera, only while the tab is visible. */
export function useSounds() {
  const isVisible = useDocumentVisibility() === 'visible'
  const player = useRef<Player | null>(null)

  useEffect(() => {
    if (!isVisible) return
    const opened = openPlayer()
    player.current = opened
    return () => {
      opened?.close()
      player.current = null
    }
  }, [isVisible])

  return {
    play: (sound: 'scan' | 'question') => player.current?.play(sound),
    /** Tells how much a card is worth. */
    ring: (sound: ValueSound | null) => sound && player.current?.ring(sound),
  }
}
