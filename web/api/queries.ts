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

const PAGE_SIZE = 60

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) throw new Error(`${url} antwortet mit Status ${response.status}`)
  return (await response.json()) as T
}

export function cardsQuery(search: { q: string; sort: Sort; desc: boolean; prints: boolean }) {
  return infiniteQueryOptions({
    queryKey: ['cards', 'search', search],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({
        q: search.q,
        sort: search.sort,
        desc: String(search.desc),
        prints: String(search.prints),
        offset: String(pageParam),
        limit: String(PAGE_SIZE),
      })
      return request<CardPage>(`/api/cards?${params}`, { signal })
    },
    initialPageParam: 0,
    getNextPageParam: (last, _pages, offset) => {
      const next = offset + last.cards.length
      return last.cards.length > 0 && next < last.total ? next : undefined
    },
    placeholderData: keepPreviousData,
  })
}

export const cardQuery = (id: string) =>
  queryOptions({
    queryKey: ['cards', 'detail', id],
    queryFn: () => request<CardDetail>(`/api/cards/${encodeURIComponent(id)}`),
    placeholderData: keepPreviousData,
  })

export const setsQuery = queryOptions({
  queryKey: ['cards', 'sets'],
  queryFn: () => request<SetInfo[]>('/api/sets'),
  staleTime: Infinity,
})

export function useImport() {
  const client = useQueryClient()
  const status = useQuery({
    queryKey: ['import'],
    queryFn: () => request<ImportStatus>('/api/import'),
    refetchInterval: ({ state }) => (state.data?.state === 'running' ? 500 : false),
  })
  const start = useMutation({
    mutationFn: () => request<ImportStatus>('/api/import', { method: 'POST' }),
    onSuccess: (data) => client.setQueryData(['import'], data),
  })

  const running = status.data?.state === 'running'
  const wasRunning = useRef(false)
  useEffect(() => {
    if (wasRunning.current && !running) void client.invalidateQueries({ queryKey: ['cards'] })
    wasRunning.current = running
  }, [running, client])

  return { status: status.data, isError: status.isError, start: () => start.mutate() }
}
