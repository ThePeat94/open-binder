import type { PointerEvent } from 'react'

/** Leaves out fingers, because they touch things while they scroll. */
export const onHover = (change: (isOver: boolean) => void) => ({
  onPointerEnter({ pointerType }: PointerEvent) {
    if (pointerType !== 'touch') change(true)
  },
  onPointerLeave({ pointerType }: PointerEvent) {
    if (pointerType !== 'touch') change(false)
  },
})
