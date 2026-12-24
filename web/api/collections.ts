import { notifications } from '@mantine/notifications'
import {
  type Collection,
  type Entry,
  type EntryPatch,
  type Move,
  type NewEntry,
  UNSORTED,
} from '../../shared/collections.ts'
import { showUndo } from '../components/undo.tsx'
import { formatCards } from '../format.ts'
import { t } from '../messages.ts'
import { send, useChange } from './request.ts'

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
    const cards = moves.reduce((sum, { quantity }) => sum + quantity, 0)
    const back = moves.map((copy) => ({ ...copy, collectionId: copy.to, to: copy.collectionId }))
    showUndo(t.addedTo(formatCards(cards), input.to.name), () => undo.mutate({ moves: back, input }))
  })
}

export const useAddCopiesToCollection = <Input extends MoveInput>(
  toMoves: (input: Input) => Move[],
  onAdded: (input: Input) => void,
  onUndone: (input: Input) => void,
) => useAddToCollection((input: Input) => moveCopies(toMoves(input)), onAdded, onUndone)

export const useAddAllToCollection = (from: number) =>
  useAddToCollection(({ to }: MoveInput) => send<Move[]>('POST', `/api/collections/${from}/move`, { to: to.id }))
