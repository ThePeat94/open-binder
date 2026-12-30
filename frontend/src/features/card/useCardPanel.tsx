import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { DeckDetail } from '../../shared/decks.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { AddHere } from './AddHere.tsx'
import { CardPanel } from './CardPanel.tsx'
import { usePreload } from './usePreload.ts'
import { useScrollToOpenCard } from './useScrollToOpenCard.ts'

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

  const order = [...new Set(ids)]
  const index = order.indexOf(selectedId)
  const [previousId, nextId] = index < 0 ? [] : [order[index - 1], order[index + 1]]
  usePreload(previousId, nextId)
  const rememberPlace = useScrollToOpenCard(selectedId)

  const open = (card: string) => {
    rememberPlace(card)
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

  useShortcuts({
    ...(previousId && { ArrowLeft: () => open(previousId) }),
    ...(nextId && { ArrowRight: () => open(nextId) }),
    ...(selectedId && { Escape: close }),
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
