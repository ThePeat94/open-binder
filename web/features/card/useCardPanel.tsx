import { useNavigate, useSearch } from '@tanstack/react-router'
import type { ReactNode } from 'react'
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
  const select = (card: string, replace: boolean) =>
    void navigate({ to: '.', search: (previous) => ({ ...previous, card }), replace })
  const open = (id: string) => select(id, selectedId !== '')
  const close = onClose ?? (() => select('', true))

  const order = [...new Set(ids)]
  const index = order.indexOf(selectedId)
  const neighbor = (step: number) => {
    const id = index >= 0 ? order[index + step] : undefined
    if (!id) return undefined
    return () => {
      open(id)
      document.querySelector(`[data-card="${id}"]`)?.scrollIntoView({ block: 'nearest' })
    }
  }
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
