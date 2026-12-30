import { useDocumentVisibility } from '@mantine/hooks'
import { useEffect, useRef } from 'react'
import { useStored } from '../../../useStored.ts'
import type { ValueSound } from './choice.ts'
import { openPlayer, type Player } from './player.ts'

/** For whoever does not look at the screen while scanning. Like the camera, only while the tab is visible. */
export function useSounds() {
  const [isOn, setIsOn] = useStored('scan-sounds', true)
  const isVisible = useDocumentVisibility() === 'visible'
  const player = useRef<Player | null>(null)

  useEffect(() => {
    if (!isOn || !isVisible) return
    const opened = openPlayer()
    player.current = opened
    return () => {
      opened?.close()
      player.current = null
    }
  }, [isOn, isVisible])

  return {
    isOn,
    toggle: () => setIsOn(!isOn),
    play: (sound: 'scan' | 'question') => player.current?.play(sound),
    /** Tells how much a card is worth. */
    ring: (sound: ValueSound | null) => sound && player.current?.ring(sound),
  }
}
