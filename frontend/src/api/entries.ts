import { notifications } from '@mantine/notifications'
import { infiniteQueryOptions, keepPreviousData, queryOptions, useMutation } from '@tanstack/react-query'
import { LONG_VISIBLE_MS, showUndo } from '../components/undo.tsx'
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
import { nextOffset, PAGE_SIZE, request, send, showError, toParams, useChange } from './request.ts'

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

/** Finds everything that matches a search, also what the page has not loaded yet. */
export const useFindCopies = (onFound: (copies: Copy[]) => void) =>
  useMutation({
    mutationFn: (search: CopySearch) => request<Copy[]>(`/api/entries/copies?${toParams(search)}`),
    onSuccess: onFound,
    onError: showError,
  })

export const countCards = (copies: Pick<Copy, 'quantity'>[]) => copies.reduce((sum, { quantity }) => sum + quantity, 0)

/** Another device was faster. */
const showEntryGone = () => void notifications.show({ message: textOf({ id: 'entryGone' }) })

export function useRemoveCopies(onRemoved: () => void) {
  const restore = useChange((copies: DatedCopy[]) => send('POST', '/api/entries/restore', { copies }))
  return useChange(
    (copies: Copy[]) => send<DatedCopy[]>('POST', '/api/entries/remove', { copies }),
    (removed) => {
      onRemoved()
      const message = t.removed(formatCards(countCards(removed)))
      const offerUndo = () =>
        showUndo(message, () => void restore.mutateAsync(removed).catch(offerUndo), LONG_VISIBLE_MS)
      if (removed.length) offerUndo()
      else showEntryGone()
    },
  )
}

type MoveInput = { to: Collection }

/** Adds copies that were in no collection before. The message offers to take exactly these out again. */
export function useAddCopies<Input extends MoveInput>(
  toCopies: (input: Input) => Copy[],
  onAdded: (input: Input) => void,
  onUndone: (input: Input) => void,
) {
  const undo = useChange(
    (input: Input) => send('POST', '/api/entries/remove', { copies: toCopies(input) }),
    (_removed, input) => onUndone(input),
  )
  return useChange(
    (input: Input) => send('POST', '/api/entries/add', { copies: toCopies(input) }),
    (_result, input) => {
      onAdded(input)
      const cards = formatCards(countCards(toCopies(input)))
      showUndo(t.addedTo(cards, input.to.name), () => undo.mutate(input), LONG_VISIBLE_MS)
    },
  )
}

const moveCopies = (moves: Move[]) => send<Move[]>('POST', '/api/entries/move', { moves })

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
  return useChange(move, (moves, input) => {
    onMoved?.(input)
    if (!moves.length) return showEntryGone()
    const back = moves.map((copy) => ({ ...copy, collectionId: copy.to, to: copy.collectionId }))
    const message = describe(formatCards(countCards(moves)), input.to.name)
    showUndo(message, () => undo.mutate(back), visibleMs)
  })
}

export const useMoveCopies = (onMoved: () => void) =>
  useMove(
    ({ to, copies }: MoveInput & { copies: Copy[] }) =>
      moveCopies(copies.filter((copy) => copy.collectionId !== to.id).map((copy) => ({ ...copy, to: to.id }))),
    { onMoved, describe: t.movedTo, visibleMs: LONG_VISIBLE_MS },
  )

export const useAddAllToCollection = (from: number) =>
  useMove(({ to }: MoveInput) => send<Move[]>('POST', `/api/collections/${from}/move`, { to: to.id }))
