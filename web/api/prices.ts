import { queryOptions } from '@tanstack/react-query'
import type { PriceHistory } from '../../shared/prices.ts'
import { request } from './request.ts'

export const cardPricesQuery = (id: string) =>
  queryOptions({
    queryKey: ['prices', 'card', id],
    queryFn: () => request<PriceHistory>(`/api/prices/cards/${encodeURIComponent(id)}`),
  })
