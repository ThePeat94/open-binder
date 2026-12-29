import { z } from 'zod'
import { type CardSummary, COLORS, type Color, type Cover, FORMATS, type Format } from './api.ts'
import { MAX_NOTE } from './collections.ts'
import type { Message } from './messages.ts'

export const SECTIONS = ['commander', 'main', 'side', 'maybe'] as const
export type Section = (typeof SECTIONS)[number]

export const MAX_DECK_NAME = 80
export const MAX_LABEL = 40
export const MAX_LABELS = 12
const deckName = z.string().trim().min(1).max(MAX_DECK_NAME)
const deckFormat = z.enum(FORMATS).nullable()

const deckText = z.string().max(200_000)

const deckFields = {
  name: deckName,
  format: deckFormat,
  built: z.boolean(),
  note: z.string().trim().max(MAX_NOTE),
  labels: z.array(z.string().trim().min(1).max(MAX_LABEL)).max(MAX_LABELS),
  pinned: z.boolean(),
  archived: z.boolean(),
  /** Null chooses the commander or the most valuable card. */
  coverCardId: z.string().nullable(),
}

export const newDeckSchema = z.object({
  name: deckName,
  format: deckFormat.default(null),
  built: deckFields.built.default(false),
  note: deckFields.note.default(''),
  labels: deckFields.labels.default([]),
  pinned: deckFields.pinned.default(false),
  archived: deckFields.archived.default(false),
  coverCardId: deckFields.coverCardId.default(null),
  /** A deck list to start with. */
  text: deckText.default(''),
})
export type NewDeck = z.input<typeof newDeckSchema>

export const deckCopySchema = z.object({ name: deckName })
export type DeckCopy = z.infer<typeof deckCopySchema>

export const deckImportSchema = z.object({
  text: deckText.min(1),
  /** Replaces the whole deck instead of adding to it. */
  replace: z.boolean().default(false),
})
export type DeckImport = z.input<typeof deckImportSchema>

export const deckPatchSchema = z.object(deckFields).partial()
export type DeckPatch = z.infer<typeof deckPatchSchema>

const MAX_CHANGE = 9999

export const deckChangesSchema = z.object({
  changes: z
    .array(
      z.object({
        cardId: z.string(),
        section: z.enum(SECTIONS),
        /** Copies to add, or to remove when negative. */
        quantity: z
          .number()
          .int()
          .min(-MAX_CHANGE)
          .max(MAX_CHANGE)
          .refine((quantity) => quantity !== 0),
      }),
    )
    .min(1),
})
/** Moving a card or choosing another printing is one removal and one addition. The negated changes undo it. */
export type DeckChange = z.infer<typeof deckChangesSchema>['changes'][number]

export const cardCopiesSchema = z.object({
  copies: z.array(z.object({ cardId: z.string(), quantity: z.number().int().min(1).max(MAX_CHANGE) })),
})
export type CardCopies = z.infer<typeof cardCopiesSchema>['copies']

/** What copying cards from a collection did to the deck. */
export type AddedCopies = {
  added: number
  /** Copies that the format does not allow in addition to those in the deck. */
  leftOut: number
  /** For undoing it. */
  changes: DeckChange[]
}

export type Legality = 'legal' | 'restricted' | 'banned' | 'not_legal'

export type Deck = {
  id: number
  name: string
  format: Format | null
  /** The deck exists in sleeves and uses its cards. Otherwise it is only an idea. */
  built: boolean
  note: string
  labels: string[]
  pinned: boolean
  archived: boolean
  coverCardId: string | null
  /** When the cards, the name or the description changed. */
  updatedAt: string
}

export type DeckCard = {
  section: Section
  quantity: number
  /**
   * The chosen printing. Without a price of its own it gets the lowest one of the other printings, and `owned` counts
   * copies of any printing.
   */
  card: CardSummary
  manaValue: number
  colorIdentity: Color[]
  /** Creatures, and the Vehicles and Spacecraft that can be a commander. */
  hasPower: boolean
  /** Whether the chosen printing may be played in the format of the deck, null without a format. */
  legality: Legality | null
  /** Only differs from `legality` in Old School, where it depends on the printing. */
  legalInOtherPrinting: boolean
  /** Only looked up for Pauper Commander, where it decides who can be the commander. */
  printedAsUncommon: boolean
}

export type DeckProblem = {
  kind: 'size' | 'sideboard' | 'copies' | 'legality' | 'commander' | 'identity'
  message: Message
  /** The card the message is about, null when it is about the whole deck. */
  oracleId: string | null
}

export const MANA = [...COLORS, 'C'] as const
export type Mana = (typeof MANA)[number]

export const CARD_TYPES = [
  'creature',
  'planeswalker',
  'battle',
  'instant',
  'sorcery',
  'artifact',
  'enchantment',
  'land',
  'other',
] as const
export type CardType = (typeof CARD_TYPES)[number]

/** Counts the commander and the main deck. Only the price includes the sideboard. */
export type DeckStats = {
  /** Cards without lands per mana value. The last number stands for seven and more. */
  curve: number[]
  averageManaValue: number | null
  /** Colored symbols in the mana costs. A hybrid symbol counts for both colors. */
  symbols: Record<Mana, number>
  /** Cards that can make this mana, where lands that fetch a land count for what they can find. */
  sources: Record<Mana, { lands: number; others: number }>
  /** Every card counts once, a creature that is also an artifact as a creature. */
  types: Record<CardType, number>
  price: number
  /** Copies of cards that have no price in any printing. */
  withoutPrice: number
}

/** A deck that contains a card in any printing. */
export type CardDeck = { id: number; name: string; built: boolean; section: Section; quantity: number }

/** How many copies of a card the deck needs outside of "maybe", compared with the copies in all collections. */
export type DeckNeed = {
  oracleId: string
  name: string
  needed: number
  /** Copies of any printing. */
  owned: number
  /** Copies to buy. Always 0 for the five basic lands, which hardly anyone keeps track of. */
  missing: number
  /** Owned copies this deck needs although other built decks already use them. */
  borrowed: number
  /** Built decks with this card. */
  otherDecks: { id: number; name: string; quantity: number }[]
  /** Lowest price for one copy in any printing. */
  price: number | null
}

export type DeckSummary = Deck & {
  /** Commander and main deck. */
  cards: number
  colors: Color[]
  /** The names of the cards in the section for commanders. */
  commanders: string[]
  /** Null without cards. */
  cover: Cover | null
  /** Includes the sideboard. */
  price: number
  problems: DeckProblem[]
  /** Copies over all cards, where `price` leaves out the ones without a price. */
  missing: { cards: number; withoutPrice: number; price: number }
  borrowed: number
}

export type DeckDetail = DeckSummary & { list: DeckCard[]; needs: DeckNeed[]; stats: DeckStats }

export type DeckImportProblem = {
  line: number
  text: string
  message: Message
  /** False when the line is missing in the deck. Otherwise only the printing differs or the name was unknown. */
  added: boolean
  /** The change that adds the card with the most similar name. */
  suggestion: (DeckChange & { name: string }) | null
}

export type DeckImportResult = {
  added: number
  problems: DeckImportProblem[]
  /** What the import did to the deck, so it can be undone. */
  changes: DeckChange[]
}
