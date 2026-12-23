import type { Entry, NewEntry, PrintingSwitch } from '../../shared/collections.ts'
import type { ArtworkStatus, ScanInput, ScanResult } from '../../shared/scan/api.ts'
import { useJob } from './queries.ts'
import { send, useChange } from './request.ts'

export const useArtworks = () => useJob<ArtworkStatus>('artworks', '/api/scan/artworks', () => {})

export const matchHashes = (hashes: string[]) => send<ScanResult>('POST', '/api/scan', { hashes } satisfies ScanInput)

type Copy = { copy: NewEntry }

export const useAddCopy = <Input extends Copy>(onAdded: (entry: Entry, input: Input) => void) =>
  useChange(({ copy }: Input) => send<Entry>('POST', '/api/entries', copy), onAdded)

export const useRemoveCopy = <Input extends Copy>(onRemoved: (input: Input) => void) =>
  useChange(
    ({ copy }: Input) => send('DELETE', '/api/entries', copy),
    (_result, input) => onRemoved(input),
  )

export const useSwitchPrinting = <Input extends { change: PrintingSwitch }>(
  onSwitched: (entry: Entry, input: Input) => void,
) => useChange(({ change }: Input) => send<Entry>('POST', '/api/entries/switch', change), onSwitched)
