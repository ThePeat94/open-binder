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
import type { Collection, EntryPage, EntrySort, Growth, Tag } from '../../shared/collections.ts'
import { request, send } from './request.ts'

const PAGE_SIZE = 60

export const toParams = (values: Record<string, string | number | boolean | undefined>) =>
  new URLSearchParams(
    Object.entries(values)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, String(value)]),
  )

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

type JobStatus = { state: 'idle' | 'running' | 'failed' }

/** Follows work on the server that takes a while. `url` answers the status and starts the work with POST. */
export function useJob<Status extends JobStatus>(key: string, url: string, onEnd: (status: Status) => void) {
  const client = useQueryClient()
  const { data: status } = useQuery({
    queryKey: [key],
    queryFn: () => request<Status>(url),
    refetchInterval: ({ state }) => (state.data?.state === 'running' ? 500 : false),
  })
  const start = useMutation({
    mutationFn: () => send<Status>('POST', url),
    onSuccess: (data) => client.setQueryData([key], data),
  })

  const latest = useRef(onEnd)
  latest.current = onEnd
  const wasRunning = useRef(false)
  useEffect(() => {
    if (!status) return
    if (wasRunning.current && status.state !== 'running') latest.current(status)
    wasRunning.current = status.state === 'running'
  }, [status])

  return { status, start: () => start.mutate() }
}

export function useImport() {
  const client = useQueryClient()
  return useJob<ImportStatus>('import', '/api/import', () => {
    void client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'import' })
  })
}
