import { type HTMLAttributes, useMemo, useRef, useState } from 'react'
import type { Copy, Entry } from '../../../shared/collections.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { useHold } from './useHold.ts'

export type Selection = {
  /** The selected copies by `keyOf`, or null while cards open their details. */
  copies: ReadonlyMap<string, Copy> | null
  toggle: (key: string, isRange?: boolean) => void
  add: (copies: Copy[]) => void
  /** Begins with nothing selected. */
  start: () => void
  stop: () => void
  /** For the list of cards, so that holding one selects it. */
  hold: HTMLAttributes<HTMLElement>
}

export const keyOf = ({ collectionId, cardId, finish, language, condition }: Omit<Copy, 'quantity'>) =>
  [collectionId, cardId, finish, language, condition].join()

const toCopy = ({ collectionId, cardId, finish, language, condition, quantity }: Entry): Copy => ({
  collectionId,
  cardId,
  finish,
  language,
  condition,
  quantity,
})

const byKey = (copies: Copy[]) => copies.map((copy) => [keyOf(copy), copy] as const)

/** The selection only changes when the user selects something, and not with the search or the order of `entries`. */
export function useSelection(entries: Entry[]): Selection {
  const [chosen, setChosen] = useState<ReadonlyMap<string, Copy> | null>(null)
  const lastKey = useRef('')
  const loaded = useMemo(() => new Map(byKey(entries.map(toCopy))), [entries])
  const copies = useMemo(
    // The quantity of a card on the page may have changed since it was selected.
    () => chosen && new Map([...chosen].map(([key, copy]) => [key, loaded.get(key) ?? copy])),
    [chosen, loaded],
  )

  const toggle = (key: string, isRange = false) => {
    const range = isRange ? between([...loaded.keys()], lastKey.current, key) : []
    lastKey.current = key
    setChosen((before) => {
      const after = new Map(before)
      if (!range.length && after.delete(key)) return after
      for (const added of range.length ? range : [key]) {
        const copy = loaded.get(added)
        if (copy) after.set(added, copy)
      }
      return after
    })
  }
  const stop = () => setChosen(null)
  useShortcuts(chosen ? { Escape: stop } : {})

  return {
    copies,
    toggle,
    add: (found) => setChosen((before) => before && new Map([...before, ...byKey(found)])),
    start: () => setChosen(new Map()),
    stop,
    hold: useHold(toggle),
  }
}

function between(keys: string[], from: string, to: string): string[] {
  const [start = -1, end = -1] = [keys.indexOf(from), keys.indexOf(to)].sort((a, b) => a - b)
  return start < 0 ? [] : keys.slice(start, end + 1)
}
