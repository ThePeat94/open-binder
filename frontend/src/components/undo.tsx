import { Button } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { t } from './messages.ts'
import classes from './undo.module.css'

const ID = 'undo'
const VISIBLE_MS = 8000
/** For changes to many cards at once, long enough to look at the result first. */
export const LONG_VISIBLE_MS = 30_000
let timer: ReturnType<typeof setTimeout> | undefined
let undoLatest: (() => void) | undefined

/** There is only one offer at a time. The next change replaces its text in place. */
export function showUndo(message: string, undo: () => void, visibleMs = VISIBLE_MS) {
  clearTimeout(timer)
  timer = setTimeout(hideUndo, visibleMs)
  undoLatest = undo
  const notification = {
    id: ID,
    autoClose: false,
    onClose: () => {
      undoLatest = undefined
    },
    message: (
      <span className={classes.undo}>
        {message}
        <Button size="xs" variant="default" className={classes.button} onClick={runUndo}>
          {t.undo}
        </Button>
      </span>
    ),
  }
  notifications.update(notification)
  notifications.show(notification)
}

/** For what would be lost otherwise: the offer comes back when undoing has failed. */
export function showUndoWithRetry(message: string, undo: () => Promise<unknown>) {
  showUndo(message, () => void undo().catch(() => showUndoWithRetry(message, undo)), LONG_VISIBLE_MS)
}

export function hideUndo() {
  clearTimeout(timer)
  notifications.hide(ID)
}

export function runUndo() {
  const undo = undoLatest
  hideUndo()
  undo?.()
}
