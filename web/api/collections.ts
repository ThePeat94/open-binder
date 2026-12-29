import { notifications } from '@mantine/notifications'
import { useMutation } from '@tanstack/react-query'
import {
  type Collection,
  type Copy,
  type CopySearch,
  type Entry,
  type EntryPatch,
  type Move,
  type NewEntry,
  type RemovedCopy,
  UNSORTED,
} from '../../shared/collections.ts'
import { LONG_VISIBLE_MS, showUndo } from '../components/undo.tsx'
import { formatCards } from '../format.ts'
import { textOf } from '../i18n.ts'
import { t } from '../messages.ts'
import { toParams } from './queries.ts'
import { request, send, showError, useChange } from './request.ts'

export const useAddEntry = (cardName: string) =>
  useChange(
    (entry: NewEntry) => send<Entry>('POST', '/api/entries', entry),
    ({ id, collectionId, collectionName, quantity }) => {
      const message =
        collectionId === UNSORTED ? t.cardAdded(cardName, quantity) : t.cardAddedTo(cardName, quantity, collectionName)
      notifications.show({ id: `added-${id}`, message })
    },
  )

export const useUpdateEntry = () =>
  useChange(({ id, ...patch }: EntryPatch & { id: number }) => send<Entry | null>('PATCH', `/api/entries/${id}`, patch))

export const useCreateCollection = (onCreated: (collection: Collection) => void) =>
  useChange((name: string) => send<Collection>('POST', '/api/collections', { name }), onCreated)

export const useRenameCollection = (onDone: () => void) =>
  useChange(({ id, name }: { id: number; name: string }) => send('PATCH', `/api/collections/${id}`, { name }), onDone)

export const useDeleteCollection = (onDone: () => void) =>
  useChange((id: number) => send('DELETE', `/api/collections/${id}`), onDone)

export const useSetTags = (oracleId: string) =>
  useChange((tags: string[]) => send<string[]>('PUT', `/api/tags/${encodeURIComponent(oracleId)}`, { tags }))

/** Finds everything that matches a search, also what the page has not loaded yet. */
export const useFindCopies = (onFound: (copies: Copy[]) => void) =>
  useMutation({
    mutationFn: (search: CopySearch) => request<Copy[]>(`/api/entries/copies?${toParams(search)}`),
    onSuccess: onFound,
    onError: showError,
  })

export const countCards = (copies: Pick<Copy, 'quantity'>[]) => copies.reduce((sum, { quantity }) => sum + quantity, 0)

export function useRemoveCopies(onRemoved: () => void) {
  const restore = useChange((copies: RemovedCopy[]) => send('POST', '/api/entries/restore', { copies }))
  return useChange(
    (copies: Copy[]) => send<RemovedCopy[]>('POST', '/api/entries/remove', { copies }),
    (removed) => {
      onRemoved()
      const message = t.removed(formatCards(countCards(removed)))
      const offerUndo = () =>
        showUndo(message, () => void restore.mutateAsync(removed).catch(offerUndo), LONG_VISIBLE_MS)
      if (removed.length) offerUndo()
      else notifications.show({ message: textOf({ id: 'entryGone' }) })
    },
  )
}

type MoveInput = { to: Collection }

const moveCopies = (moves: Move[]) => send<Move[]>('POST', '/api/entries/move', { moves })

/** `move` answers which copies are in the collection now, and the message offers to put exactly these back. */
function useAddToCollection<Input extends MoveInput>(
  move: (input: Input) => Promise<Move[]>,
  onAdded?: (input: Input) => void,
  onUndone?: (input: Input) => void,
) {
  const undo = useChange(
    ({ moves }: { moves: Move[]; input: Input }) => moveCopies(moves),
    (_moves, { input }) => onUndone?.(input),
  )
  return useChange(move, (moves, input) => {
    onAdded?.(input)
    const back = moves.map((copy) => ({ ...copy, collectionId: copy.to, to: copy.collectionId }))
    showUndo(t.addedTo(formatCards(countCards(moves)), input.to.name), () => undo.mutate({ moves: back, input }))
  })
}

export const useAddCopiesToCollection = <Input extends MoveInput>(
  toMoves: (input: Input) => Move[],
  onAdded: (input: Input) => void,
  onUndone: (input: Input) => void,
) => useAddToCollection((input: Input) => moveCopies(toMoves(input)), onAdded, onUndone)

export const useAddAllToCollection = (from: number) =>
  useAddToCollection(({ to }: MoveInput) => send<Move[]>('POST', `/api/collections/${from}/move`, { to: to.id }))
