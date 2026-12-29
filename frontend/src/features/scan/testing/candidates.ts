import type { ScanCandidate, ScanPrinting, ScanResult } from '../../../shared/scan/api.ts'

export const printing = (id: string, overrides: Partial<ScanPrinting> = {}) =>
  ({
    id,
    setCode: id.split('-')[0],
    collectorNumber: id.split('-')[1],
    releasedAt: '2020-01-01',
    sameLook: true,
    ...overrides,
  }) as ScanPrinting

export const candidate = (name: string, ...printings: ScanPrinting[]): ScanCandidate => ({
  oracleId: name,
  name,
  distance: 10,
  hash: 0,
  printings: printings.length ? printings : [printing(`${name}-1`)],
})

export const sure = (card: ScanCandidate): ScanResult => ({ confidence: 'sure', candidates: [card] })
