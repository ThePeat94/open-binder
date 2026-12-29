import { z } from 'zod'
import type { CardSummary } from '../api.ts'
import type { Finish } from '../collections.ts'
import type { Message } from '../messages.ts'
import { HASH_BITS } from './hash.ts'

export const MAX_HASHES = 64
/** Folder with worker, program and language data of the text recognition. */
export const OCR_FILES = '/api/scan/ocr/'

export const scanInputSchema = z.object({
  /** Hashes of the same photo with slightly different corners, as written by `formatHash`. */
  hashes: z
    .array(z.string().regex(new RegExp(`^[0-9a-f]{${HASH_BITS / 4}}$`)))
    .min(1)
    .max(MAX_HASHES),
})
export type ScanInput = z.infer<typeof scanInputSchema>

export type ScanPrinting = CardSummary & {
  /** A small picture for lists. */
  thumb: string | null
  prices: Record<Finish, number | null>
  releasedAt: string
  /** False when the picture belongs to this printing, but sits in a different frame than on the photo. */
  sameLook: boolean
}

export type ScanCandidate = {
  oracleId: string
  name: string
  /** Bits that differ from the photo: 0 is the same picture, unrelated pictures are around 128. */
  distance: number
  /** Which of the sent hashes fits best. */
  hash: number
  /** Printings with this picture, those that look like the photo first. */
  printings: ScanPrinting[]
}

export type ScanResult = {
  /** `sure`: far closer than chance allows and no other card is similar. `unsure`: ask the person. */
  confidence: 'sure' | 'unsure' | 'none'
  candidates: ScanCandidate[]
}

export type ArtworkStatus = {
  state: 'idle' | 'running' | 'failed'
  percent: number
  error: Message | null
  artworks: number
  hashed: number
  /** Pictures that could not be loaded in the last run. The next run tries them again. */
  skipped: number
  /** The card data is from before the scanner existed and has to be loaded once more. */
  needsCardData: boolean
}
