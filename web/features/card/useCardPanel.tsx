import { useNavigate, useSearch } from '@tanstack/react-router'
import { type ReactNode, useLayoutEffect, useRef } from 'react'
import type { DeckDetail } from '../../../shared/decks.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { CardPanel } from './CardPanel.tsx'

export type CardPanelControl = { selectedId: string; open: (id: string) => void; panel: ReactNode }

/**
 * Keeps the opened card in the URL, so the back button closes it and links can point to it.
 * `onClose` replaces what the close button of the panel does.
 */
export function useCardPanel(ids: string[], deck?: DeckDetail, onClose?: () => void): CardPanelControl {
  const { card: selectedId = '' } = useSearch({ strict: false })
  const navigate = useNavigate()
  const lastCard = useRef<Element>(undefined)
  const select = (card: string, replace: boolean) => {
    if (card) lastCard.current = findOnPage(card)
    void navigate({ to: '.', search: (previous) => ({ ...previous, card }), replace, resetScroll: false })
  }
  const open = (id: string) => select(id, selectedId !== '')
  const close = onClose ?? (() => select('', true))

  const order = [...new Set(ids)]
  const index = order.indexOf(selectedId)
  const neighbor = (step: number) => {
    const id = index >= 0 ? order[index + step] : undefined
    return id ? () => open(id) : undefined
  }
  // The panel takes room from the cards, which can move the card to another row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the panel opens, changes or closes
  useLayoutEffect(() => void lastCard.current?.scrollIntoView({ block: 'nearest' }), [selectedId])
  useShortcuts({
    ArrowLeft: () => neighbor(-1)?.(),
    ArrowRight: () => neighbor(1)?.(),
    Escape: () => selectedId && close(),
  })

  return {
    selectedId,
    open,
    panel: selectedId ? (
      <CardPanel
        id={selectedId}
        deck={deck}
        onClose={close}
        onSelect={open}
        onPrevious={neighbor(-1)}
        onNext={neighbor(1)}
      />
    ) : null,
  }
}

/** The same card can be on the page several times, for example as a foil. The clicked one has the focus in most browsers. */
function findOnPage(id: string): Element | undefined {
  const places = [...document.querySelectorAll(`[data-card="${id}"]`)]
  const isOnScreen = (place: Element) => {
    const { top, bottom } = place.getBoundingClientRect()
    return bottom > 0 && top < innerHeight
  }
  return places.find((place) => place.matches(':focus')) ?? places.find(isOnScreen) ?? places[0]
}
