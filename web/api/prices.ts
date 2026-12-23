import { notifications } from '@mantine/notifications'
import { keepPreviousData, queryOptions, useQueryClient } from '@tanstack/react-query'
import type { MoversSearch, PriceBackfillStatus, PriceHistory, PriceMovers, ValueHistory } from '../../shared/prices.ts'
import { formatDate } from '../format.ts'
import { toParams, useJob } from './queries.ts'
import { request } from './request.ts'

export const cardPricesQuery = (id: string) =>
  queryOptions({
    queryKey: ['prices', 'card', id],
    queryFn: () => request<PriceHistory>(`/api/prices/cards/${encodeURIComponent(id)}`),
  })

export const valueQuery = (collection: number | undefined) =>
  queryOptions({
    queryKey: ['prices', 'value', collection ?? 'all'],
    queryFn: () => request<ValueHistory>(`/api/prices/value?${toParams({ collection })}`),
  })

export const moversQuery = (search: Pick<MoversSearch, 'days' | 'by' | 'limit'>) =>
  queryOptions({
    queryKey: ['prices', 'movers', search],
    queryFn: () => request<PriceMovers>(`/api/prices/movers?${toParams(search)}`),
    placeholderData: keepPreviousData,
  })

export function useBackfill() {
  const client = useQueryClient()
  return useJob<PriceBackfillStatus>('backfill', '/api/prices/backfill', ({ state, from }) => {
    if (state === 'failed') return
    void client.invalidateQueries({ queryKey: ['prices'] })
    notifications.show({
      id: 'backfill',
      message: from ? `Der Preisverlauf reicht jetzt bis zum ${formatDate(from)} zurück.` : 'Preise geladen.',
    })
  })
}
