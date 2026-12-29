import { z } from 'zod'
import type { CardSummary } from './api.ts'
import type { Locale } from './i18n.ts'

export const FINISHES = ['nonfoil', 'foil', 'etched'] as const
export type Finish = (typeof FINISHES)[number]

export const CONDITIONS = ['mint', 'near_mint', 'excellent', 'good', 'light_played', 'played', 'poor'] as const
export type Condition = (typeof CONDITIONS)[number]

export const LANGUAGES = ['en', 'de', 'fr', 'it', 'es', 'pt', 'ja', 'ko', 'ru', 'zhs', 'zht'] as const
export type Language = (typeof LANGUAGES)[number]

export const ENTRY_SORTS = ['added', 'name', 'quantity', 'cmc', 'price', 'released', 'number'] as const
export type EntrySort = (typeof ENTRY_SORTS)[number]

/** The place for cards that are in none of the user's collections. It always exists and stays as it is. */
export const UNSORTED = 0
/** The interface shows this name instead of the one in the database. */
export const UNSORTED_NAME: Record<Locale, string> = { en: 'Unsorted', de: 'Ohne Kollektion' }

const MAX_QUANTITY = 9999
const quantity = z.number().int().min(1).max(MAX_QUANTITY)

export const collectionInputSchema = z.object({ name: z.string().trim().min(1).max(80) })
export type CollectionInput = z.infer<typeof collectionInputSchema>

export const newEntrySchema = z.object({
  /** Without a collection the card goes into the first one, or stays unsorted when there is none. */
  collectionId: z.number().int().optional(),
  cardId: z.string(),
  finish: z.enum(FINISHES).default('nonfoil'),
  language: z.enum(LANGUAGES).default('en'),
  condition: z.enum(CONDITIONS).default('near_mint'),
  quantity: quantity.default(1),
})
export type NewEntry = z.input<typeof newEntrySchema>

/** Moves copies to another printing of the card, for example after a scan that guessed the wrong one. */
export const printingSwitchSchema = newEntrySchema.extend({
  to: z.object({ cardId: z.string(), finish: z.enum(FINISHES) }),
})
export type PrintingSwitch = z.input<typeof printingSwitchSchema>

/**
 * Equal copies in one collection. Lists are changed with these and not with the numbers of the entries, because SQLite
 * gives the number of a deleted entry to the next one, which another device may just have added.
 */
export const copySchema = newEntrySchema.extend({ collectionId: z.number().int() })
export type Copy = z.output<typeof copySchema>
export const copiesInputSchema = z.object({ copies: z.array(copySchema) })

export const removedCopySchema = copySchema.extend({ addedAt: z.string() })
export type RemovedCopy = z.output<typeof removedCopySchema>
export const removedCopiesSchema = z.object({ copies: z.array(removedCopySchema) })

/** `quantity` copies go from one collection to another and keep their date. `addedAt` is for moving them back. */
export const moveSchema = copySchema.extend({ to: z.number().int(), addedAt: z.string().optional() })
export type Move = z.output<typeof moveSchema>
export const movesInputSchema = z.object({ moves: z.array(moveSchema) })
export const moveAllInputSchema = z.object({ to: z.number().int() })

export const entryPatchSchema = z
  .object({
    collectionId: z.number().int(),
    finish: z.enum(FINISHES),
    language: z.enum(LANGUAGES),
    condition: z.enum(CONDITIONS),
    /** Zero removes the entry. */
    quantity: quantity.or(z.literal(0)),
  })
  .partial()
export type EntryPatch = z.infer<typeof entryPatchSchema>

export const entrySearchSchema = z.object({
  collection: z.coerce.number().int().optional(),
  q: z.string().max(500).default(''),
  sort: z.enum(ENTRY_SORTS).default('added'),
  desc: z.stringbool().default(true),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(200).default(60),
})
export type EntrySearch = z.infer<typeof entrySearchSchema>

export const copySearchSchema = entrySearchSchema.pick({ collection: true, q: true })
export type CopySearch = z.infer<typeof copySearchSchema>

export type Collection = { id: number; name: string; cards: number; prints: number; value: number }

export type Entry = {
  id: number
  collectionId: number
  collectionName: string
  cardId: string
  finish: Finish
  language: Language
  condition: Condition
  quantity: number
  price: number | null
}

export type EntryPage = {
  /** Number of entries, while `cards` counts every copy. */
  total: number
  cards: number
  value: number
  entries: (Entry & { card: CardSummary })[]
}

export const tagsInputSchema = z.object({ tags: z.array(z.string().trim().min(1).max(40)).max(30) })

export type Tag = { name: string; cards: number }
