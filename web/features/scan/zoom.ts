import { useLocalStorage } from '@mantine/hooks'
import { type TouchEvent, useRef } from 'react'

/** Fine around the normal size, because a card has to fit into the guide to about a tenth. */
const STEPS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.7, 1.9, 2.1, 2.4, 2.7, 3, 3.5, 4]
const [MIN, MAX] = [STEPS[0] as number, STEPS.at(-1) as number]

export const limitZoom = (zoom: number) => (zoom >= MIN ? Math.min(MAX, Math.round(zoom * 20) / 20) : MIN)
export const largerZoom = (zoom: number) => STEPS.find((step) => step > zoom + 0.01) ?? MAX
export const smallerZoom = (zoom: number) => STEPS.findLast((step) => step < zoom - 0.01) ?? MIN

export type Zoom = ReturnType<typeof useZoom>

/** How much the camera image is enlarged. Every device remembers its own value, for phones that stand in a holder. */
export function useZoom() {
  const [value, setValue] = useLocalStorage({
    key: 'scan-zoom',
    defaultValue: 1,
    getInitialValueInEffect: false,
    deserialize: (text) => limitZoom(Number(text ?? 1)),
  })
  const pinch = useRef<{ zoom: number; distance: number } | null>(null)
  const change = (zoom: number) => setValue(limitZoom(zoom))
  return {
    value,
    change,
    /** For the element that two fingers pull apart or together. */
    pinch: {
      onTouchStart({ touches }: TouchEvent) {
        pinch.current = touches.length === 2 ? { zoom: value, distance: distanceOf(touches) } : null
      },
      onTouchMove({ touches }: TouchEvent) {
        if (pinch.current && touches.length === 2) {
          change((pinch.current.zoom * distanceOf(touches)) / pinch.current.distance)
        }
      },
    },
  }
}

function distanceOf({ 0: a, 1: b }: TouchEvent['touches']): number {
  return a && b ? Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) : 1
}
