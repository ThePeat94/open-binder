import { useReducedMotion } from '@mantine/hooks'
import { useState } from 'react'
import { useShortcuts } from '../../useShortcuts.ts'
import { useStored } from '../../useStored.ts'
import { useSwipe } from '../card/useSwipe.ts'
import { pageAfter, pagesBeside, turnsTo } from './pages.ts'

/** The pages before and after a turn. The one that moves lies on the right at 0 and on the left at 1. */
export type Turn = { lower: number[]; upper: number[]; from: number; to: number }

type Options = {
  pages: number
  isSpread: boolean
  /** How far a finger can move, in pixels. */
  width: number
  /** Under this name the device remembers the open page. */
  placeKey: string
  hasArrowKeys: boolean
}

/** Leads through the pages of the binder with buttons, arrow keys and fingers. */
export function useLeafing({ pages, isSpread, width, placeKey, hasArrowKeys }: Options) {
  const [place, setPlace] = useStored(placeKey, 0)
  const [turn, setTurn] = useState<Turn | null>(null)
  const isCalm = useReducedMotion()
  const last = turnsTo(pages, isSpread)
  const current = Math.min(turnsTo(place, isSpread), last)
  const pagesAfter = (turns: number) => pagesBeside(pageAfter(turns, isSpread), isSpread)
  const turnTo = (target: number, from: number, to: number): Turn => {
    const [lower, upper] = [Math.min(current, target), Math.max(current, target)]
    return { lower: pagesAfter(lower), upper: pagesAfter(upper), from, to }
  }

  const goTo = (target: number) => {
    if (target === current) return
    const [from, to] = target > current ? [0, 1] : [1, 0]
    setTurn(isCalm ? null : turnTo(target, dragged?.from ?? from, to))
    setPlace(pageAfter(target, isSpread))
  }
  const previous = current > 0 ? () => goTo(current - 1) : undefined
  const next = current < last ? () => goTo(current + 1) : undefined
  useShortcuts(hasArrowKeys ? { ...(previous && { ArrowLeft: previous }), ...(next && { ArrowRight: next }) } : {})

  const { offset, handlers } = useSwipe({ onPrevious: previous, onNext: next })
  const distance = Math.min(Math.abs(offset) / width, 1)
  const dragged =
    offset < 0 && next
      ? turnTo(current + 1, distance, distance)
      : offset > 0 && previous
        ? turnTo(current - 1, 1 - distance, 1 - distance)
        : null

  return {
    current,
    last,
    shown: pagesAfter(current),
    pagesAfter,
    /** What moves at the moment, by itself or with a finger. */
    moving: dragged ?? turn,
    isDragged: dragged !== null,
    goTo,
    goToPage: (page: number) => goTo(turnsTo(page, isSpread)),
    previous,
    next,
    handlers,
    onTurned: () => setTurn(null),
  }
}
