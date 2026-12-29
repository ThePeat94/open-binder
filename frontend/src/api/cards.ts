import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { CardDetail, CardPage, SetInfo, Sort } from '../shared/api.ts'
import { nextOffset, PAGE_SIZE, request, toParams } from './request.ts'

export function cardsQuery(search: { q: string; sort: Sort; desc: boolean; prints: boolean; deck?: number }) {
  return infiniteQueryOptions({
    queryKey: ['cards', 'search', search],
    queryFn: ({ pageParam, signal }) =>
      request<CardPage>(`/api/cards?${toParams({ ...search, offset: pageParam, limit: PAGE_SIZE })}`, { signal }),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) => nextOffset(offset, last.cards.length, last.total),
    placeholderData: keepPreviousData,
  })
}

export const cardQuery = (id: string) =>
  queryOptions({
    queryKey: ['cards', 'detail', id],
    queryFn: () => request<CardDetail>(`/api/cards/${encodeURIComponent(id)}`),
    placeholderData: keepPreviousData,
  })

export const setsQuery = queryOptions({ queryKey: ['sets'], queryFn: () => request<SetInfo[]>('/api/sets') })
