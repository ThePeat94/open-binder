import { type QueryKey, queryOptions, useQueryClient } from '@tanstack/react-query'
import type {
  Deck,
  DeckChange,
  DeckCopy,
  DeckDetail,
  DeckImport,
  DeckImportResult,
  DeckPatch,
  DeckSummary,
  NewDeck,
} from '../../shared/decks.ts'
import { formatDeckText } from '../../shared/deckText.ts'
import { hideUndo, showUndo } from '../components/undo.tsx'
import { formatCards } from '../format.ts'
import { t } from '../messages.ts'
import { request, send, useChange } from './request.ts'

export const decksQuery = queryOptions({ queryKey: ['decks'], queryFn: () => request<DeckSummary[]>('/api/decks') })

export const deckQuery = (id: number) =>
  queryOptions({ queryKey: ['decks', id], queryFn: () => request<DeckDetail>(`/api/decks/${id}`) })

/** Search results do not depend on decks, and loading them again would slow down adding many cards. */
const isDeckData = ([area, kind]: QueryKey) => area === 'decks' || (area === 'cards' && kind === 'detail')

export const useCreateDeck = (onCreated: (deck: Deck & DeckImportResult) => void) =>
  useChange((deck: NewDeck) => send<Deck & DeckImportResult>('POST', '/api/decks', deck), onCreated, isDeckData)

export const useUpdateDeck = (id: number, onDone?: () => void) =>
  useChange((patch: DeckPatch) => send<Deck>('PATCH', `/api/decks/${id}`, patch), onDone, isDeckData)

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
    isDeckData,
  )
  return edit
}

export function useImportDeckText(id: number, onDone: (result: DeckImportResult) => void) {
  const edit = useEditDeck(id)
  return useChange(
    (input: DeckImport) => send<DeckImportResult>('POST', `/api/decks/${id}/import`, input),
    (result) => {
      if (result.changes.length) {
        showUndo(t.added(formatCards(result.added)), () => edit.mutate({ changes: negate(result.changes) }))
      }
      onDone(result)
    },
    isDeckData,
  )
}

export const useCopyDeck = (id: number, onCopied: (copy: Deck) => void) =>
  useChange((copy: DeckCopy) => send<Deck>('POST', `/api/decks/${id}/copy`, copy), onCopied, isDeckData)

export function useDeleteDeck({ id, name, format, built, list }: DeckDetail, onDeleted: () => void) {
  const restore = useCreateDeck(() => {})
  return useChange(
    (_: undefined) => send('DELETE', `/api/decks/${id}`),
    () => {
      showUndo(t.deckDeleted(name), () => restore.mutate({ name, format, built, text: formatDeckText(list) }))
      onDeleted()
    },
    isDeckData,
  )
}

const negate = (changes: DeckChange[]) => changes.map((change) => ({ ...change, quantity: -change.quantity }))
