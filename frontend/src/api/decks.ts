import { notifications } from '@mantine/notifications'
import { type QueryKey, queryOptions, useQueryClient } from '@tanstack/react-query'
import { LONG_VISIBLE_MS, showUndo } from '../components/undo.tsx'
import { FORMAT_LABEL, formatCards } from '../format.ts'
import { t } from '../messages.ts'
import type { Copy } from '../shared/collections.ts'
import type {
  AddedCopies,
  Deck,
  DeckChange,
  DeckCopy,
  DeckDetail,
  DeckImport,
  DeckImportResult,
  DeckPatch,
  DeckSummary,
  NewDeck,
} from '../shared/decks.ts'
import { formatDeckText } from '../shared/deckText.ts'
import { LONG_LIMIT, request, send, useChange } from './request.ts'

export const decksQuery = queryOptions({ queryKey: ['decks'], queryFn: () => request<DeckSummary[]>('/api/decks') })

export const deckQuery = (id: number) =>
  queryOptions({ queryKey: ['decks', id], queryFn: () => request<DeckDetail>(`/api/decks/${id}`) })

const isDeckOrCard = ([area, kind]: QueryKey) => area === 'decks' || (area === 'cards' && kind === 'detail')
/** The search in a deck shows the printings that the deck has. */
const isDeckData = (key: QueryKey) =>
  isDeckOrCard(key) || (key[1] === 'search' && (key[2] as { deck?: number }).deck !== undefined)

const useDeckChange = <Input, Result>(
  change: (input: Input) => Promise<Result>,
  onDone?: (result: Result, input: Input) => void,
) => useChange(change, onDone, isDeckData)

export const useCreateDeck = (onCreated: (deck: Deck & DeckImportResult) => void) =>
  useDeckChange((deck: NewDeck) => send<Deck & DeckImportResult>('POST', '/api/decks', deck, LONG_LIMIT), onCreated)

export const useUpdateDeck = (id: number, onDone?: () => void) =>
  useDeckChange((patch: DeckPatch) => send<Deck>('PATCH', `/api/decks/${id}`, patch), onDone)

/** The message offers to undo the changes. What undoes them has none. */
type Edit = { changes: DeckChange[]; message?: string }

/** `isFromSearch` keeps the results as they are, because loading them again would slow down adding many cards. */
export function useEditDeck(id: number, isFromSearch = false) {
  const client = useQueryClient()
  const edit = useChange(
    ({ changes }: Edit) => send<DeckDetail>('POST', `/api/decks/${id}/cards`, { changes }),
    (deck, { changes, message }) => {
      client.setQueryData(deckQuery(id).queryKey, deck)
      if (message) showUndo(message, () => edit.mutate({ changes: negate(changes) }))
    },
    isFromSearch ? isDeckOrCard : isDeckData,
  )
  return edit
}

/** Copies cards from the collection. When the format allows none of them, nothing happens except for a message. */
export function useCopyToDeck() {
  const undo = useDeckChange(({ id, changes }: { id: number; changes: DeckChange[] }) =>
    send('POST', `/api/decks/${id}/cards`, { changes }),
  )
  return useDeckChange(
    ({ deck, copies }: { deck: Deck; copies: Copy[] }) =>
      send<AddedCopies>(
        'POST',
        `/api/decks/${deck.id}/copies`,
        { copies: copies.map(({ cardId, quantity }) => ({ cardId, quantity })) },
        LONG_LIMIT,
      ),
    ({ added, leftOut, changes }, { deck: { id, name, format } }) => {
      const formatName = format ? FORMAT_LABEL[format] : ''
      if (!added) return void notifications.show({ message: t.deckIsFull(name, formatName) })
      const message = t.copiedToDeck(formatCards(added), name)
      const reason = leftOut ? `. ${t.leftOut(formatCards(leftOut), formatName)}` : ''
      showUndo(message + reason, () => undo.mutate({ id, changes: negate(changes) }), LONG_VISIBLE_MS)
    },
  )
}

export function useImportDeckText(id: number, onDone: (result: DeckImportResult) => void) {
  const edit = useEditDeck(id)
  return useDeckChange(
    (input: DeckImport) => send<DeckImportResult>('POST', `/api/decks/${id}/import`, input, LONG_LIMIT),
    (result) => {
      if (result.changes.length) {
        showUndo(t.added(formatCards(result.added)), () => edit.mutate({ changes: negate(result.changes) }))
      }
      onDone(result)
    },
  )
}

export const useCopyDeck = (id: number, onCopied: (copy: Deck) => void) =>
  useDeckChange((copy: DeckCopy) => send<Deck>('POST', `/api/decks/${id}/copy`, copy), onCopied)

export function useArchiveDeck({ id, name }: Deck) {
  const undo = useUpdateDeck(id)
  return useDeckChange(
    (archived: boolean) => send<Deck>('PATCH', `/api/decks/${id}`, { archived }),
    (_, archived) => {
      const message = archived ? t.deckArchived(name) : t.deckUnarchived(name)
      showUndo(message, () => undo.mutate({ archived: !archived }))
    },
  )
}

export function useDeleteDeck(onDeleted?: () => void) {
  const restore = useCreateDeck(() => {})
  return useDeckChange(
    ({ id }: DeckDetail) => send('DELETE', `/api/decks/${id}`),
    (_, { name, format, built, note, labels, pinned, archived, coverCardId, list }) => {
      const fields = { name, format, built, note, labels, pinned, archived, coverCardId }
      showUndo(t.deckDeleted(name), () => restore.mutate({ ...fields, text: formatDeckText(list) }))
      onDeleted?.()
    },
  )
}

const negate = (changes: DeckChange[]) => changes.map((change) => ({ ...change, quantity: -change.quantity }))
