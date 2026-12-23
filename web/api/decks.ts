import { queryOptions, useQueryClient } from '@tanstack/react-query'
import type { Deck, DeckChange, DeckDetail, DeckPatch, DeckSummary, NewDeck } from '../../shared/decks.ts'
import { hideUndo, showUndo } from '../components/undo.tsx'
import { request, send, useChange } from './request.ts'

export const decksQuery = queryOptions({ queryKey: ['decks'], queryFn: () => request<DeckSummary[]>('/api/decks') })

export const deckQuery = (id: number) =>
  queryOptions({ queryKey: ['decks', id], queryFn: () => request<DeckDetail>(`/api/decks/${id}`) })

export const useCreateDeck = (onCreated: (deck: Deck) => void) =>
  useChange((deck: NewDeck) => send<Deck>('POST', '/api/decks', deck), onCreated)

export const useUpdateDeck = (id: number, onDone?: () => void) =>
  useChange((patch: DeckPatch) => send<Deck>('PATCH', `/api/decks/${id}`, patch), onDone)

/** Without a message the change itself is an undo, which ends the offer to undo. */
type Edit = { changes: DeckChange[]; message?: string }

export function useEditDeck(id: number) {
  const client = useQueryClient()
  const edit = useChange(
    ({ changes }: Edit) => send<DeckDetail>('POST', `/api/decks/${id}/cards`, { changes }),
    (deck, { changes, message }) => {
      client.setQueryData(deckQuery(id).queryKey, deck)
      if (message) showUndo(message, () => edit.mutate({ changes: negate(changes) }))
      else hideUndo()
    },
  )
  return edit
}

const negate = (changes: DeckChange[]) => changes.map((change) => ({ ...change, quantity: -change.quantity }))
