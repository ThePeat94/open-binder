import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { MoversSearch, PriceHistory, PriceMovers, ValueHistory } from '../../shared/prices.ts'
import { toParams } from './queries.ts'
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
