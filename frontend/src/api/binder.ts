import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import type { CardPage, CardSummary } from '../shared/api.ts'
import type { Binder, BinderSettings } from '../shared/collections.ts'
import { nextOffset, request, send, showError, toParams } from './request.ts'

export const binderQuery = (collection: number) =>
  queryOptions({
    queryKey: ['binder', collection],
    queryFn: () => request<Binder>(`/api/collections/${collection}/binder`),
  })

/** It is pending until the cards have the new order too. */
export function useSetUpBinder(collection: number) {
  const client = useQueryClient()
  const { queryKey } = binderQuery(collection)
  return useMutation({
    scope: { id: queryKey.join() },
    mutationFn: ({ columns, rows, order, newPages, eachCopy }: BinderSettings) =>
      send('PUT', `/api/collections/${collection}/binder`, { columns, rows, order, newPages, eachCopy }),
    onSuccess: (_result, { columns, rows, order, newPages, eachCopy }) => {
      const before = client.getQueryData(queryKey)
      if (before && JSON.stringify(before.order) === JSON.stringify(order)) {
        client.setQueryData(queryKey, { ...before, columns, rows, newPages, eachCopy })
      } else {
        return client.invalidateQueries({ queryKey })
      }
    },
    onError: showError,
  })
}

const LARGEST_PAGE = 200

/** Every card of a set in the order of the numbers. */
export const cardsOfSetQuery = (code: string) =>
  queryOptions({
    queryKey: ['cards', 'set', code],
    async queryFn({ signal }) {
      const search = { q: `s=${code} include:extras`, sort: 'number', desc: false, prints: true, limit: LARGEST_PAGE }
      const cards: CardSummary[] = []
      let offset: number | undefined = 0
      while (offset !== undefined) {
        const page: CardPage = await request(`/api/cards?${toParams({ ...search, offset })}`, { signal })
        cards.push(...page.cards)
        offset = nextOffset(offset, page.cards.length, page.total)
      }
      return cards
    },
  })
