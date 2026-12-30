import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import type { CardPage, CardSummary } from '../shared/api.ts'
import type { Binder, BinderSettings, Copy, Entry, EntryPage } from '../shared/collections.ts'
import { collectionsQuery } from './collections.ts'
import { isUserData, LONG_LIMIT, nextOffset, request, send, showError, toParams } from './request.ts'

export const binderQuery = (collection: number) =>
  queryOptions({
    queryKey: ['binder', collection],
    queryFn: () => request<Binder>(`/api/collections/${collection}/binder`, { limit: LONG_LIMIT }),
  })

/** What still has to go into the binder. The list stays as it is while the user works through it. */
export const sortingQuery = (collection: number) =>
  queryOptions({ ...binderQuery(collection), queryKey: ['sorting', collection], staleTime: Infinity, gcTime: 0 })

type Marking = { entries: Entry[]; isSorted: boolean; onFailed: () => void }

/** Notes that all copies of these entries are in their place, or that they are not there yet. */
export function useMarkSorted() {
  const client = useQueryClient()
  return useMutation({
    scope: { id: 'mark sorted' },
    mutationFn: ({ entries, isSorted }: Marking) =>
      send('POST', '/api/entries/sorted', { copies: entries.map(toSortedCopies), isSorted }, LONG_LIMIT),
    onSuccess: () =>
      void client.invalidateQueries({ predicate: ({ queryKey }) => isUserData(queryKey) && queryKey[0] !== 'sorting' }),
    onError: (error, { onFailed }) => {
      showError(error)
      onFailed()
    },
  })
}

const toSortedCopies = ({ collectionId, cardId, finish, language, condition, toSort }: Entry): Copy => ({
  collectionId,
  cardId,
  finish,
  language,
  condition,
  quantity: toSort,
})

/** It is pending until the cards have the new order too. */
export function useSetUpBinder(collection: number) {
  const client = useQueryClient()
  const { queryKey } = binderQuery(collection)
  return useMutation({
    scope: { id: queryKey.join() },
    mutationFn: (binder: BinderSettings) => send('PUT', `/api/collections/${collection}/binder`, settingsOf(binder)),
    onSuccess: (_result, binder) => {
      const settings = settingsOf(binder)
      const before = client.getQueryData(queryKey)
      if (before?.sheets !== settings.sheets) void client.invalidateQueries({ queryKey: collectionsQuery.queryKey })
      if (before && JSON.stringify(before.order) === JSON.stringify(settings.order)) {
        client.setQueryData(queryKey, { ...before, ...settings })
      } else {
        return client.invalidateQueries({ queryKey })
      }
    },
    onError: showError,
  })
}

const settingsOf = ({ columns, rows, sheets, order, newPages, eachCopy, gaps, emptyPages }: BinderSettings) => ({
  columns,
  rows,
  sheets,
  order,
  newPages,
  eachCopy,
  gaps,
  emptyPages,
})

const LARGEST_PAGE = 200

/** Every card of a set in the order of the numbers. */
export const cardsOfSetQuery = (code: string) =>
  queryOptions({
    queryKey: ['cards', 'set', code],
    queryFn: ({ signal }) =>
      readEveryPage<CardSummary>(async (offset) => {
        const page = await readCardsOfSet(code, offset, signal)
        return { items: page.cards, total: page.total }
      }),
  })

/** The card with the lowest number of a set has place 1. */
export const partWith = (place: number) => Math.floor((place - 1) / LARGEST_PAGE)
export const placeInPart = (place: number) => (place - 1) % LARGEST_PAGE

/** The set in parts, because some have thousands of cards. The parts count from 0. */
export const partOfSetQuery = (code: string, part: number) =>
  queryOptions({
    queryKey: ['cards', 'set', code, part],
    queryFn: async ({ signal }) => ({
      code,
      part,
      cards: (await readCardsOfSet(code, part * LARGEST_PAGE, signal)).cards,
    }),
  })

function readCardsOfSet(code: string, offset: number, signal: AbortSignal) {
  const search = { q: `s=${code} include:extras`, sort: 'number', desc: false, prints: true }
  return request<CardPage>(`/api/cards?${toParams({ ...search, offset, limit: LARGEST_PAGE })}`, { signal })
}

/** What the user has from a set, in all collections together. */
export const entriesOfSetQuery = (code: string) =>
  queryOptions({
    queryKey: ['entries', 'set', code],
    queryFn: ({ signal }) =>
      readEveryPage<EntryPage['entries'][number]>(async (offset) => {
        const search = { q: `s=${code}`, sort: 'number', desc: false }
        const page = await request<EntryPage>(`/api/entries?${toParams({ ...search, offset, limit: LARGEST_PAGE })}`, {
          signal,
        })
        return { items: page.entries, total: page.total }
      }),
  })

async function readEveryPage<Item>(read: (offset: number) => Promise<{ items: Item[]; total: number }>) {
  const all: Item[] = []
  let offset: number | undefined = 0
  while (offset !== undefined) {
    const { items, total } = await read(offset)
    all.push(...items)
    offset = nextOffset(offset, items.length, total)
  }
  return all
}
