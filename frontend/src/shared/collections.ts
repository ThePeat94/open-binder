import type { CardSummary, Color, Cover } from './api.ts'
import type { Locale } from './i18n.ts'

export const FINISHES = ['nonfoil', 'foil', 'etched'] as const
export type Finish = (typeof FINISHES)[number]

export const CONDITIONS = ['mint', 'near_mint', 'excellent', 'good', 'light_played', 'played', 'poor'] as const
export type Condition = (typeof CONDITIONS)[number]

export const LANGUAGES = ['en', 'de', 'fr', 'it', 'es', 'pt', 'ja', 'ko', 'ru', 'zhs', 'zht'] as const
export type Language = (typeof LANGUAGES)[number]

/** With these the list falls into groups, for example one for every color. */
const GROUPED_SORTS = ['color', 'type', 'cmc', 'rarity', 'set'] as const
export const ENTRY_SORTS = ['added', 'name', 'price', 'quantity', 'released', ...GROUPED_SORTS] as const
export type EntrySort = (typeof ENTRY_SORTS)[number]

/** Lands with a color belong to the color. */
export type ColorGroup = Color | 'multi' | 'colorless' | 'land'

/** The place for cards that are in none of the user's collections. It always exists and stays as it is. */
export const UNSORTED = 0
/** The interface shows this name instead of the one in the database. */
export const UNSORTED_NAME: Record<Locale, string> = { en: 'Unsorted', de: 'Ohne Kollektion' }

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
export const MAX_TAG_NAME = 40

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
  /** How many each real binder has. Zero when the user has not told, and then the app cannot know where the cards are. */
  binderSheets: number
  /** How many cards still have to go to their place in this binder. */
  toSort: number
}

export const sumCollections = (collections: Collection[]) => ({
  cards: collections.reduce((sum, { cards }) => sum + cards, 0),
  value: collections.reduce((sum, { value }) => sum + value, 0),
})

export type CollectionInput = { name: string; color?: CollectionColor }
export type CollectionPatch = Partial<Pick<Collection, 'name' | 'color' | 'note' | 'pinned' | 'coverCardId'>>

/**
 * Equal copies in one collection. Lists are changed with these and not with the numbers of the entries, because another
 * device may have changed an entry in the meantime.
 */
export type Copy = {
  collectionId: number
  cardId: string
  finish: Finish
  language: Language
  condition: Condition
  quantity: number
}
/** `toSort` of the copies still have to go to their place in the binder. */
export type DatedCopy = Copy & { addedAt: string; toSort?: number }

/** `keepCards` says that the cards are now unsorted. */
export type DeletedCollection = {
  collection: Required<CollectionPatch> & { id: number }
  copies: DatedCopy[]
  keepCards: boolean
}

/**
 * `quantity` copies go from one collection to another and keep their date. `addedAt` and `toSort` are for moving them
 * back.
 */
export type Move = Copy & { to: number; addedAt?: string; toSort?: number }

/**
 * One plain English copy in near mint unless told otherwise. Without a collection the card goes into the first one, or
 * stays unsorted when there is none.
 */
export type NewEntry = Pick<Copy, 'cardId'> & Partial<Copy>

export type EntryPatch = Partial<Omit<Copy, 'cardId'>> & {
  /** How many of the copies change. Without it all of them do. */
  copies?: number
}

export type CopySearch = { collection?: number; q: string }

export type Entry = Copy & {
  id: number
  collectionName: string
  price: number | null
  /** How many of the copies still have to go to their place in the binder. */
  toSort: number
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

export const BINDER_SORTS = [...ENTRY_SORTS, 'number'] as const
export type BinderSort = (typeof BINDER_SORTS)[number]
export type BinderOrder = { by: BinderSort; desc: boolean }

/** For one row and for one column of a page. */
export const MAX_POCKETS = 6
export const MAX_SHEETS = 100

/** How the cards of a collection are spread over the pages of a binder. */
export type BinderSettings = {
  columns: number
  rows: number
  /** Each has a page on both sides. After them the next binder begins. Zero is a binder that is as thick as necessary. */
  sheets: number
  /** Up to three that follow each other, for example by color, and within a color by price. The first makes the groups. */
  order: BinderOrder[]
  /** Every group starts on a new page. */
  newPages: boolean
  /** Every copy has a pocket of its own. Otherwise only the best one of each card is in the binder. */
  eachCopy: boolean
  /** Missing cards keep their pocket free. Only counts when the cards are in the order of their numbers. */
  gaps: boolean
  /** The gaps also fill pages on which every card is missing. */
  emptyPages: boolean
}

/** The cards come in the order of the binder. */
export type Binder = BinderSettings & {
  entries: EntryPage['entries']
  /** Every set in the binder by its code. */
  sets: Record<string, BinderSet>
}
/** The places are by the ID of the card. The card with the lowest number of the set has place 1. */
export type BinderSet = { cards: number; places: Record<string, number> }

/** How many cards there were at the end of each day until today. It starts with the day before the first card. */
export type Growth = { days: string[]; cards: number[] }

export type Tag = {
  name: string
  /** Every copy counts. */
  cards: number
  /** How many different cards with this tag are not in the collection. */
  missing: number
}
export type SharedTag = { name: string; isOnAll: boolean }
export type TagChange = { tag: string; isSet: boolean; cardIds: string[] }
