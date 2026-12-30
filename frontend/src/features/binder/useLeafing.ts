import { useReducedMotion } from '@mantine/hooks'
import { useState } from 'react'
import { useShortcuts } from '../../useShortcuts.ts'
import { useStored } from '../../useStored.ts'
import { useSwipe } from '../card/useSwipe.ts'
import { pageAfter, pagesBeside, turnsTo } from './pages.ts'

/** The pages before and after a turn. The one that moves lies on the right at 0 and on the left at 1. */
export type Turn = { lower: number[]; upper: number[]; from: number; to: number }

type Options = {
  /** In all binders together. */
  pages: number
  pagesPerBinder: number
  isSpread: boolean
  /** How far a finger can move, in pixels. */
  width: number
  /** Under this name the device remembers the open page. */
  placeKey: string
  hasArrowKeys: boolean
}

/** Leads through the pages of the binders with buttons, arrow keys and fingers. Each binder counts its own turns. */
export function useLeafing({ pages, pagesPerBinder, isSpread, width, placeKey, hasArrowKeys }: Options) {
  const [stored, setPlace] = useStored(placeKey, 0)
  const [turn, setTurn] = useState<Turn | null>(null)
  const isCalm = useReducedMotion()
  const place = Math.min(Math.max(stored, 1), pages)
  const binder = Math.floor((place - 1) / pagesPerBinder)
  const before = binder * pagesPerBinder
  const pagesInBinder = Math.min(pagesPerBinder, pages - before)
  const last = turnsTo(pagesInBinder, isSpread)
  const current = turnsTo(place - before, isSpread)
  const pagesAfter = (turns: number) => pagesBeside(pageAfter(turns, isSpread), isSpread)
  const turnTo = (target: number, from: number, to: number): Turn => {
    const [lower, upper] = [Math.min(current, target), Math.max(current, target)]
    return { lower: pagesAfter(lower), upper: pagesAfter(upper), from, to }
  }

  const goTo = (target: number) => {
    if (target === current) return
    const [from, to] = target > current ? [0, 1] : [1, 0]
    setTurn(isCalm ? null : turnTo(target, dragged?.from ?? from, to))
    setPlace(before + Math.max(pageAfter(target, isSpread), 1))
  }
  const goToPage = (page: number) => {
    if (Math.floor((page - 1) / pagesPerBinder) === binder) return goTo(turnsTo(page - before, isSpread))
    setTurn(null)
    setPlace(page)
  }
  const toPrevious = () => (current > 0 ? goTo(current - 1) : goToPage(before))
  const toNext = () => (current < last ? goTo(current + 1) : goToPage(before + pagesPerBinder + 1))
  const previous = current > 0 || before > 0 ? toPrevious : undefined
  const next = current < last || before + pagesPerBinder < pages ? toNext : undefined
  useShortcuts(hasArrowKeys ? { ...(previous && { ArrowLeft: previous }), ...(next && { ArrowRight: next }) } : {})

  const { offset, handlers } = useSwipe({ onPrevious: previous, onNext: next })
  const distance = Math.min(Math.abs(offset) / width, 1)
  const dragged =
    offset < 0 && current < last
      ? turnTo(current + 1, distance, distance)
      : offset > 0 && current > 0
        ? turnTo(current - 1, 1 - distance, 1 - distance)
        : null

  return {
    /** The open binder. The first one is 0. */
    binder,
    /** How many pages are in the binders before the open one. */
    before,
    pagesInBinder,
    current,
    last,
    shown: pagesAfter(current),
    pagesAfter,
    /** What moves at the moment, by itself or with a finger. */
    moving: dragged ?? turn,
    isDragged: dragged !== null,
    goTo,
    goToPage,
    previous,
    next,
    handlers,
    onTurned: () => setTurn(null),
  }
}
