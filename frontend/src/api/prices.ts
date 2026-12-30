import { notifications } from '@mantine/notifications'
import { keepPreviousData, queryOptions, useQueryClient } from '@tanstack/react-query'
import { formatDate } from '../format.ts'
import { t } from '../messages.ts'
import type { MoversSearch, PriceBackfillStatus, PriceHistory, PriceMovers, ValueHistory } from '../shared/prices.ts'
import { useJob } from './job.ts'
import { LONG_LIMIT, request, toParams } from './request.ts'

export const cardPricesQuery = (id: string) =>
  queryOptions({
    queryKey: ['prices', 'card', id],
    queryFn: () => request<PriceHistory>(`/api/prices/cards/${encodeURIComponent(id)}`),
  })

export const valueQuery = (collection: number | undefined) =>
  queryOptions({
    queryKey: ['prices', 'value', collection ?? 'all'],
    queryFn: () => request<ValueHistory>(`/api/prices/value?${toParams({ collection })}`, { limit: LONG_LIMIT }),
  })

export const moversQuery = (search: MoversSearch) =>
  queryOptions({
    queryKey: ['prices', 'movers', search],
    queryFn: () => request<PriceMovers>(`/api/prices/movers?${toParams(search)}`, { limit: LONG_LIMIT }),
    placeholderData: keepPreviousData,
  })

export function useBackfill() {
  const client = useQueryClient()
  return useJob<PriceBackfillStatus>('backfill', '/api/prices/backfill', ({ state, from }) => {
    if (state === 'failed') return
    void client.invalidateQueries({ queryKey: ['prices'] })
    notifications.show({
      id: 'backfill',
      message: from ? t.pricesReachBack(formatDate(from)) : t.pricesLoaded,
    })
  })
}
