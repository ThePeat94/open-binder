import { type ParsedLocation, useRouter } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef } from 'react'

/** Keeps the card that was opened last on the screen. The returned function has to know it before the panel opens. */
export function useScrollToOpenCard(selectedId: string): (id: string) => void {
  const router = useRouter()
  const lastCard = useRef<Element>(undefined)
  const showLastCard = () => void lastCard.current?.scrollIntoView({ block: 'nearest' })

  // The panel takes room from the cards, which can move the card to another row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the panel opens, changes or closes
  useLayoutEffect(showLastCard, [selectedId])
  // Going back, the router scrolls to where the page was before, no matter which card was open last.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the function only reads a ref
  useEffect(
    () =>
      router.subscribe('onRendered', ({ pathChanged, fromLocation, toLocation }) => {
        if (!pathChanged && hasCard(fromLocation) && !hasCard(toLocation)) showLastCard()
      }),
    [router],
  )
  return (id) => {
    lastCard.current = findOnPage(id)
  }
}

const hasCard = (location?: ParsedLocation) => Boolean((location?.search as { card?: string } | undefined)?.card)

/** The same card can be on the page several times, for example as a foil. The clicked one has the focus in most browsers. */
function findOnPage(id: string): Element | undefined {
  const places = [...document.querySelectorAll(`[data-card="${id}"]`)]
  const isOnScreen = (place: Element) => {
    const { top, bottom } = place.getBoundingClientRect()
    return bottom > 0 && top < innerHeight
  }
  return places.find((place) => place.matches(':focus')) ?? places.find(isOnScreen) ?? places[0]
}
