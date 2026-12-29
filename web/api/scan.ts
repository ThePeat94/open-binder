import type { ArtworkStatus, ScanInput, ScanResult } from '../../shared/scan/api.ts'
import { useJob } from './queries.ts'
import { send } from './request.ts'

export const useArtworks = () => useJob<ArtworkStatus>('artworks', '/api/scan/artworks', () => {})

export const matchHashes = (hashes: string[]) => send<ScanResult>('POST', '/api/scan', { hashes } satisfies ScanInput)
