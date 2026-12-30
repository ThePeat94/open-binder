import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import type { Binder, BinderSettings } from '../shared/collections.ts'
import { request, send, showError } from './request.ts'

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
