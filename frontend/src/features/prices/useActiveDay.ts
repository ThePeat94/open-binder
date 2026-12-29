import { type KeyboardEvent, type PointerEvent, useState } from 'react'

/** The day that is chosen with the pointer or the keys, by its place in `positions`, the x of every day in the chart. */
export function useActiveDay(positions: number[]) {
  const [active, setActive] = useState<number | null>(null)
  const last = positions.length - 1

  function activateNearest(event: PointerEvent) {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left
    const distances = positions.map((position) => Math.abs(position - x))
    setActive(distances.indexOf(Math.min(...distances)))
  }

  function onKeyDown(event: KeyboardEvent) {
    const current = active ?? last
    const target = {
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      PageDown: current - 7,
      PageUp: current + 7,
      Home: 0,
      End: last,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    setActive(Math.max(0, Math.min(last, target)))
  }

  return {
    active,
    handlers: {
      onFocus: () => setActive((index) => index ?? last),
      onBlur: () => setActive(null),
      onKeyDown,
      onPointerDown: activateNearest,
      onPointerMove: activateNearest,
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType === 'mouse') setActive(null)
      },
    },
  }
}
