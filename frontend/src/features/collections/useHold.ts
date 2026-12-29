import { type HTMLAttributes, useEffect, useRef } from 'react'

const HOLD_MS = 500
const TOLERANCE = 10
const VIBRATION = 30

const NOT_PRESSED = { x: 0, y: 0, timer: 0, isTouch: false, isHeld: false }

/** Handlers for a list of elements with `data-key`. Holding one for a moment calls `onHold` and is not a click. */
export function useHold(onHold: (key: string) => void): HTMLAttributes<HTMLElement> & { 'data-hold': true } {
  const press = useRef(NOT_PRESSED)
  const cancel = () => clearTimeout(press.current.timer)
  useEffect(() => () => clearTimeout(press.current.timer), [])

  return {
    'data-hold': true,
    onPointerDown({ target, clientX: x, clientY: y, pointerType, isPrimary, button }) {
      cancel()
      press.current = NOT_PRESSED
      const key = findKey(target as Element)
      if (!key || !isPrimary || button !== 0) return
      const hold = () => {
        press.current = { ...press.current, isHeld: true }
        navigator.vibrate?.(VIBRATION)
        onHold(key)
      }
      press.current = { x, y, timer: window.setTimeout(hold, HOLD_MS), isTouch: pointerType !== 'mouse', isHeld: false }
    },
    onPointerMove({ clientX, clientY }) {
      if (Math.hypot(clientX - press.current.x, clientY - press.current.y) > TOLERANCE) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu(event) {
      if (press.current.isTouch) event.preventDefault()
    },
    onClickCapture(event) {
      // A click with the keyboard has no `detail`, and phones may not send one after a long touch.
      if (press.current.isHeld && event.detail > 0) event.stopPropagation()
      press.current = NOT_PRESSED
    },
  }
}

/** The buttons for the quantity keep their own meaning. */
const findKey = (target: Element) =>
  target.closest('input, button:not([data-card])') ? undefined : target.closest<HTMLElement>('[data-key]')?.dataset.key
