import { z } from 'zod'
import { type CardSummary, COLORS, type Cover, type Rarity } from './api.ts'
import type { Locale } from './i18n.ts'

export const FINISHES = ['nonfoil', 'foil', 'etched'] as const
export type Finish = (typeof FINISHES)[number]

export const CONDITIONS = ['mint', 'near_mint', 'excellent', 'good', 'light_played', 'played', 'poor'] as const
export type Condition = (typeof CONDITIONS)[number]

export const LANGUAGES = ['en', 'de', 'fr', 'it', 'es', 'pt', 'ja', 'ko', 'ru', 'zhs', 'zht'] as const
export type Language = (typeof LANGUAGES)[number]

/** With these the list falls into groups, for example one for every color. */
const GROUPED_SORTS = ['color', 'type', 'cmc', 'rarity', 'set'] as const
export type GroupedSort = (typeof GROUPED_SORTS)[number]
export const ENTRY_SORTS = ['added', 'name', 'price', 'quantity', 'released', ...GROUPED_SORTS] as const
export type EntrySort = (typeof ENTRY_SORTS)[number]

/** The groups in the order in which collectors sort their cards. Lands with a color belong to the color. */
export const COLOR_GROUPS = [...COLORS, 'multi', 'colorless', 'land'] as const
export type ColorGroup = (typeof COLOR_GROUPS)[number]
export const RARITY_ORDER: Rarity[] = ['bonus', 'special', 'common', 'uncommon', 'rare', 'mythic']

/** The place for cards that are in none of the user's collections. It always exists and stays as it is. */
export const UNSORTED = 0
/** The interface shows this name instead of the one in the database. */
export const UNSORTED_NAME: Record<Locale, string> = { en: 'Unsorted', de: 'Ohne Kollektion' }

const MAX_QUANTITY = 9999
const quantity = z.number().int().min(1).max(MAX_QUANTITY)

export const COLLECTION_COLORS = ['teal', 'amber', 'blue', 'orange', 'red', 'green', 'violet', 'pink', 'gray'] as const
export type CollectionColor = (typeof COLLECTION_COLORS)[number]

/** For a new collection: the first color that the fewest others have. Gray is for the unsorted cards. */
export function suggestColor(used: CollectionColor[]): CollectionColor {
  const uses = (color: CollectionColor) => used.filter((candidate) => candidate === color).length
  return COLLECTION_COLORS.filter((color) => color !== 'gray').reduce((best, color) =>
    uses(color) < uses(best) ? color : best,
  )
}

export const MAX_COLLECTION_NAME = 80
export const MAX_NOTE = 2000

export const collectionInputSchema = z.object({
  name: z.string().trim().min(1).max(MAX_COLLECTION_NAME),
  color: z.enum(COLLECTION_COLORS).optional(),
})
export type CollectionInput = z.infer<typeof collectionInputSchema>

export const collectionPatchSchema = collectionInputSchema
  .extend({
    note: z.string().trim().max(MAX_NOTE),
    pinned: z.boolean(),
    /** Null chooses the most valuable card. */
    coverCardId: z.string().nullable(),
  })
  .partial()
export type CollectionPatch = z.infer<typeof collectionPatchSchema>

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

/** `keepCards` says that the cards are now unsorted. */
export const deletedCollectionSchema = z.object({
  collection: collectionPatchSchema.required().extend({ id: z.number().int().positive() }),
  copies: z.array(removedCopySchema),
  keepCards: z.boolean(),
})
export type DeletedCollection = z.output<typeof deletedCollectionSchema>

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
    /** How many of the copies change. Without it all of them do. */
    copies: quantity,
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

export type Collection = {
  id: number
  name: string
  color: CollectionColor
  note: string
  pinned: boolean
  /** The chosen card, null when the most valuable one is the cover. */
  coverCardId: string | null
  /** Null without cards. */
  cover: Cover | null
  cards: number
  prints: number
  value: number
  /** When the latest card came in. */
  lastAddedAt: string | null
}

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
  /** The order of the list, which decides what the groups are. */
  sort: EntrySort
  /** How many cards each group has in the whole list. Empty when the order does not make groups. */
  groups: Record<string, number>
  entries: (Entry & { collectionColor: CollectionColor; card: CardSummary; group: string | null })[]
}

export const MAX_TAG_NAME = 40
const tagNameSchema = z.string().trim().min(1).max(MAX_TAG_NAME)
export const tagsInputSchema = z.object({ tags: z.array(tagNameSchema).max(30) })
export const tagInputSchema = z.object({ name: tagNameSchema })

const tagChangeSchema = z.object({ tag: tagNameSchema, isSet: z.boolean(), cardIds: z.array(z.string()) })
export type TagChange = z.output<typeof tagChangeSchema>
export const tagChangesSchema = z.object({ changes: z.array(tagChangeSchema).max(100) })
export const tagsOfCardsSchema = z.object({ cardIds: z.array(z.string()) })

export type Tag = {
  name: string
  /** Every copy counts. */
  cards: number
  /** How many different cards with this tag are not in the collection. */
  missing: number
}
export type SharedTag = { name: string; isOnAll: boolean }
