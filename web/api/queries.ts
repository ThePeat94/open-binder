import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import type { CardDetail, CardPage, ImportStatus, SetInfo, Sort } from '../../shared/api.ts'
import type { Collection, EntryPage, EntrySort, Tag } from '../../shared/collections.ts'
import { request, send } from './request.ts'

const PAGE_SIZE = 60

export const toParams = (values: Record<string, string | number | boolean | undefined>) =>
  new URLSearchParams(
    Object.entries(values)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, String(value)]),
  )

export function cardsQuery(search: { q: string; sort: Sort; desc: boolean; prints: boolean }) {
  return infiniteQueryOptions({
    queryKey: ['cards', 'search', search],
    queryFn: ({ pageParam, signal }) =>
      request<CardPage>(`/api/cards?${toParams({ ...search, offset: pageParam, limit: PAGE_SIZE })}`, { signal }),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) => nextOffset(offset, last.cards.length, last.total),
    placeholderData: keepPreviousData,
  })
}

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

function nextOffset(offset: number, received: number, total: number): number | undefined {
  return received > 0 && offset + received < total ? offset + received : undefined
}

export const cardQuery = (id: string) =>
  queryOptions({
    queryKey: ['cards', 'detail', id],
    queryFn: () => request<CardDetail>(`/api/cards/${encodeURIComponent(id)}`),
    placeholderData: keepPreviousData,
  })

export const setsQuery = queryOptions({ queryKey: ['sets'], queryFn: () => request<SetInfo[]>('/api/sets') })

export const tagsQuery = queryOptions({ queryKey: ['tags'], queryFn: () => request<Tag[]>('/api/tags') })

export const collectionsQuery = queryOptions({
  queryKey: ['collections'],
  queryFn: () => request<Collection[]>('/api/collections'),
})

export function useImport() {
  const client = useQueryClient()
  const status = useQuery({
    queryKey: ['import'],
    queryFn: () => request<ImportStatus>('/api/import'),
    refetchInterval: ({ state }) => (state.data?.state === 'running' ? 500 : false),
  })
  const start = useMutation({
    mutationFn: () => send<ImportStatus>('POST', '/api/import'),
    onSuccess: (data) => client.setQueryData(['import'], data),
  })

  const running = status.data?.state === 'running'
  const wasRunning = useRef(false)
  useEffect(() => {
    if (wasRunning.current && !running) {
      void client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'import' })
    }
    wasRunning.current = running
  }, [running, client])

  return { status: status.data, start: () => start.mutate() }
}
