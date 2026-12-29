import { useQueryClient } from '@tanstack/react-query'
import { type ParsedLocation, useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import type { DeckDetail } from '../../../shared/decks.ts'
import { cardQuery } from '../../api/queries.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { AddHere } from './AddHere.tsx'
import { CardPanel } from './CardPanel.tsx'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** The step that opened a card. Going back from it closes the card and changes nothing else. */
    opensCard?: boolean
  }
}

export type CardPanelControl = { selectedId: string; open: (id: string) => void; panel: ReactNode }

type Options = {
  /** The deck whose page is open. */
  deck?: DeckDetail | undefined
  /** The collection whose page is open. */
  collectionId?: number | undefined
  /** Replaces what the close button of the panel does. */
  onClose?: () => void
}

/** Keeps the opened card in the URL, so the back button closes it and links can point to it. */
export function useCardPanel(ids: string[], { deck, collectionId, onClose }: Options = {}): CardPanelControl {
  const { card: selectedId = '' } = useSearch({ strict: false })
  const navigate = useNavigate()
  const router = useRouter()
  const client = useQueryClient()
  const lastCard = useRef<Element>(undefined)
  const showLastCard = () => void lastCard.current?.scrollIntoView({ block: 'nearest' })
  const open = (card: string) => {
    lastCard.current = findOnPage(card)
    void navigate({
      to: '.',
      search: (previous) => ({ ...previous, card }),
      resetScroll: false,
      ...(selectedId ? { replace: true, state: true } : { state: { opensCard: true } }),
    })
  }
  const close =
    onClose ??
    (() => {
      if (router.state.location.state.opensCard) router.history.back()
      else
        void navigate({ to: '.', search: (previous) => ({ ...previous, card: '' }), replace: true, resetScroll: false })
    })

  const order = [...new Set(ids)]
  const index = order.indexOf(selectedId)
  const [previousId, nextId] = index < 0 ? [] : [order[index - 1], order[index + 1]]

  // Going through the cards should not have to wait for the next one.
  useEffect(() => {
    for (const id of [previousId, nextId]) {
      if (!id) continue
      void client.ensureQueryData(cardQuery(id)).then(
        ({ images: [front] }) => {
          if (front) new Image().src = front
        },
        () => {},
      )
    }
  }, [client, previousId, nextId])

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
  useShortcuts({
    ArrowLeft: () => previousId && open(previousId),
    ArrowRight: () => nextId && open(nextId),
    Escape: () => selectedId && close(),
  })

  const panel = selectedId ? (
    <CardPanel
      id={selectedId}
      deck={deck}
      onClose={close}
      onSelect={open}
      onPrevious={previousId ? () => open(previousId) : undefined}
      onNext={nextId ? () => open(nextId) : undefined}
    />
  ) : null
  return {
    selectedId,
    open,
    panel: panel && collectionId !== undefined ? <AddHere collectionId={collectionId}>{panel}</AddHere> : panel,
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
