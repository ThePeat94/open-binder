import { type TouchEvent, useRef, useState } from 'react'

/** About as far as a thumb moves without thinking. */
const FAR_ENOUGH = 56

type Props = { onPrevious: (() => void) | undefined; onNext: (() => void) | undefined }

/** Follows the finger to the side and leads to the next card when it lets go far enough from where it started. */
export function useSwipe({ onPrevious, onNext }: Props) {
  const start = useRef<number | null>(null)
  const moved = useRef(0)
  const [offset, setOffset] = useState(0)
  const move = (distance: number) => {
    moved.current = distance
    setOffset(distance)
  }
  const begin = (x: number | null) => {
    start.current = x
    move(0)
  }
  return {
    offset,
    handlers: {
      onTouchStart: ({ touches }: TouchEvent) => begin(touches.length === 1 ? (touches[0]?.clientX ?? null) : null),
      onTouchMove: ({ touches }: TouchEvent) => {
        if (start.current === null) return
        const distance = (touches[0]?.clientX ?? 0) - start.current
        const isLast = distance > 0 ? !onPrevious : !onNext
        move(isLast ? distance / 5 : distance)
      },
      onTouchEnd: () => {
        if (Math.abs(moved.current) >= FAR_ENOUGH) (moved.current > 0 ? onPrevious : onNext)?.()
        begin(null)
      },
      /** The browser has taken over, for example to scroll. */
      onTouchCancel: () => begin(null),
    },
  }
}
