import { queryOptions } from '@tanstack/react-query'
import type { Language } from '../../shared/collections.ts'
import type { ArtworkStatus, ScanInput, ScanResult } from '../../shared/scan/api.ts'
import { useJob } from './queries.ts'
import { request, send } from './request.ts'

export const useArtworks = () => useJob<ArtworkStatus>('artworks', '/api/scan/artworks', () => {})

export const matchHashes = (hashes: string[]) => send<ScanResult>('POST', '/api/scan', { hashes } satisfies ScanInput)

export type LocalName = { name: string | null }

export const localNameQuery = (cardId: string, language: Language) =>
  queryOptions({
    queryKey: ['local names', cardId, language],
    queryFn: () => request<LocalName>(`/api/cards/${encodeURIComponent(cardId)}/names/${language}`),
    staleTime: Number.POSITIVE_INFINITY,
  })
