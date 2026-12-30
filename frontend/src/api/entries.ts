import { notifications } from '@mantine/notifications'
import { infiniteQueryOptions, keepPreviousData, queryOptions, useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { LONG_VISIBLE_MS, type NextStep, showUndo, showUndoWithRetry } from '../components/undo.tsx'
import { formatCards } from '../format.ts'
import { textOf } from '../i18n.ts'
import { t } from '../messages.ts'
import {
  type Collection,
  type Copy,
  type CopySearch,
  type DatedCopy,
  type Entry,
  type EntryPage,
  type EntryPatch,
  type EntrySort,
  type Growth,
  type Move,
  type NewEntry,
  UNSORTED,
} from '../shared/collections.ts'
import { LONG_LIMIT, nextOffset, PAGE_SIZE, request, send, showError, toParams, useChange } from './request.ts'

export function entriesQuery(search: { collection?: number; q: string; sort: EntrySort; desc: boolean }) {
  return infiniteQueryOptions({
    queryKey: ['entries', search],
    queryFn: ({ pageParam, signal }) =>
      request<EntryPage>(`/api/entries?${toParams({ ...search, offset: pageParam, limit: PAGE_SIZE })}`, { signal }),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) => nextOffset(offset, last.entries.length, last.total),
    placeholderData: keepPreviousData,
  })
}

/** How many cards there are from each set. The keys are the codes of the sets. */
export const ownSetsQuery = (search: { collection: number | undefined; q: string }) =>
  queryOptions({
    queryKey: ['entries', 'sets', search],
    queryFn: async ({ signal }) => {
      const page = await request<EntryPage>(`/api/entries?${toParams({ ...search, sort: 'set', limit: 1 })}`, {
        signal,
      })
      return page.groups
    },
    placeholderData: keepPreviousData,
  })

const LATEST = 12

export const latestEntriesQuery = queryOptions({
  queryKey: ['entries', 'latest'],
  queryFn: () => request<EntryPage>(`/api/entries?${toParams({ sort: 'added', limit: LATEST })}`),
})

const MOST_VALUABLE = 24

export const mostValuableQuery = (collection: number) =>
  queryOptions({
    queryKey: ['entries', 'most valuable', collection],
    queryFn: () =>
      request<EntryPage>(`/api/entries?${toParams({ collection, sort: 'price', desc: true, limit: MOST_VALUABLE })}`),
  })

export const growthQuery = (collection: number | undefined) =>
  queryOptions({
    queryKey: ['entries', 'growth', collection ?? 'all'],
    queryFn: () => request<Growth>(`/api/entries/growth?${toParams({ collection })}`),
  })

/** Adds one copy. The message offers to take it back, no matter how many are there by then. */
export function useAddEntry() {
  const undo = useChange((copy: Copy) => send('POST', '/api/entries/remove', { copies: [copy] }))
  return useChange(
    ({ cardName, ...entry }: NewEntry & { cardName: string }) => send<Entry>('POST', '/api/entries', entry),
    ({ cardId, collectionId, collectionName, finish, language, condition, quantity }, { cardName }) => {
      const message =
        collectionId === UNSORTED ? t.cardAdded(cardName, quantity) : t.cardAddedTo(cardName, quantity, collectionName)
      showUndo(message, () => undo.mutate({ cardId, collectionId, finish, language, condition, quantity: 1 }))
    },
  )
}

export const useUpdateEntry = () =>
  useChange(({ id, ...patch }: EntryPatch & { id: number }) => send<Entry | null>('PATCH', `/api/entries/${id}`, patch))

/** An entry with no copies left is removed, and the message offers to bring it back. */
export function useSetQuantity() {
  const update = useUpdateEntry()
  const remove = useRemoveCopies()
  return (entry: Entry, quantity: number) =>
    quantity === 0 ? remove.mutate([entry]) : update.mutate({ id: entry.id, quantity })
}

/** Finds everything that matches a search, also what the page has not loaded yet. */
export const useFindCopies = (onFound: (copies: Copy[]) => void) =>
  useMutation({
    mutationFn: (search: CopySearch) =>
      request<Copy[]>(`/api/entries/copies?${toParams(search)}`, { limit: LONG_LIMIT }),
    onSuccess: onFound,
    onError: showError,
  })

export const countCards = (copies: Pick<Copy, 'quantity'>[]) => copies.reduce((sum, { quantity }) => sum + quantity, 0)

/** Another device was faster. */
const showEntryGone = () => void notifications.show({ message: textOf({ id: 'entryGone' }) })

export function useRemoveCopies(onRemoved?: () => void) {
  const restore = useChange((copies: DatedCopy[]) => send('POST', '/api/entries/restore', { copies }, LONG_LIMIT))
  return useChange(
    (copies: Copy[]) => send<DatedCopy[]>('POST', '/api/entries/remove', { copies }, LONG_LIMIT),
    (removed) => {
      onRemoved?.()
      if (!removed.length) return showEntryGone()
      showUndoWithRetry(t.removed(formatCards(countCards(removed))), () => restore.mutateAsync(removed))
    },
  )
}

/** New cards in a real binder have a place there, and the message leads to the list of them. */
function usePutAway() {
  const navigate = useNavigate()
  return ({ id, binderSheets }: Collection): NextStep | undefined => {
    const params = { collectionId: String(id) }
    const run = () => void navigate({ to: '/collections/$collectionId/sort', params })
    return binderSheets > 0 ? { label: t.putAway, run } : undefined
  }
}

type Addition = { to: Collection; copies: Copy[]; onAdded: () => void; onUndone: () => void }

/** Adds copies that were in no collection before. The message offers to take exactly these out again. */
export function useAddCopies() {
  const putAway = usePutAway()
  const undo = useChange(
    ({ copies }: Addition) => send('POST', '/api/entries/remove', { copies }),
    (_removed, { onUndone }) => onUndone(),
  )
  return useChange(
    ({ copies }: Addition) => send('POST', '/api/entries/add', { copies }),
    (_added, addition) => {
      addition.onAdded()
      const cards = formatCards(countCards(addition.copies))
      const message = t.addedTo(cards, addition.to.name)
      showUndo(message, () => undo.mutate(addition), LONG_VISIBLE_MS, putAway(addition.to))
    },
  )
}

type MoveInput = { to: Collection }

const moveCopies = (moves: Move[]) => send<Move[]>('POST', '/api/entries/move', { moves }, LONG_LIMIT)

type MoveOptions<Input> = {
  onMoved?: (input: Input) => void
  describe?: (cards: string, collection: string) => string
  visibleMs?: number
}

/** `move` answers which copies are in the collection now, and the message offers to put exactly these back. */
function useMove<Input extends MoveInput>(
  move: (input: Input) => Promise<Move[]>,
  { onMoved, describe = t.addedTo, visibleMs }: MoveOptions<Input> = {},
) {
  const undo = useChange(moveCopies)
  const putAway = usePutAway()
  return useChange(move, (moves, input) => {
    onMoved?.(input)
    if (!moves.length) return showEntryGone()
    const back = moves.map((copy) => ({ ...copy, collectionId: copy.to, to: copy.collectionId }))
    const message = describe(formatCards(countCards(moves)), input.to.name)
    showUndo(message, () => undo.mutate(back), visibleMs, putAway(input.to))
  })
}

export const useMoveCopies = (onMoved?: () => void) =>
  useMove(
    ({ to, copies }: MoveInput & { copies: Copy[] }) =>
      moveCopies(copies.filter((copy) => copy.collectionId !== to.id).map((copy) => ({ ...copy, to: to.id }))),
    { ...(onMoved && { onMoved }), describe: t.movedTo, visibleMs: LONG_VISIBLE_MS },
  )

export const useAddAllToCollection = (from: number) =>
  useMove(({ to }: MoveInput) => send<Move[]>('POST', `/api/collections/${from}/move`, { to: to.id }, LONG_LIMIT))
