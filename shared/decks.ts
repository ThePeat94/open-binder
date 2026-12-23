import { z } from 'zod'
import { type CardSummary, type Color, FORMATS, type Format } from './api.ts'

export const SECTIONS = ['commander', 'main', 'side', 'maybe'] as const
export type Section = (typeof SECTIONS)[number]

const deckName = z.string().trim().min(1).max(80)
const deckFormat = z.enum(FORMATS).nullable()

export const newDeckSchema = z.object({ name: deckName, format: deckFormat.default(null) })
export type NewDeck = z.input<typeof newDeckSchema>

export const deckPatchSchema = z.object({ name: deckName, format: deckFormat }).partial()
export type DeckPatch = z.infer<typeof deckPatchSchema>

const MAX_CHANGE = 999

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
    .min(1)
    .max(1000),
})
/** Moving a card or choosing another printing is one removal and one addition. The negated changes undo it. */
export type DeckChange = z.infer<typeof deckChangesSchema>['changes'][number]

export type Legality = 'legal' | 'restricted' | 'banned' | 'not_legal'

export type Deck = { id: number; name: string; format: Format | null; updatedAt: string }

export type DeckCard = {
  section: Section
  quantity: number
  /** The chosen printing with its own price, while `owned` counts copies of any printing. */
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
  message: string
  /** The card the message is about, null when it is about the whole deck. */
  oracleId: string | null
}

export type DeckSummary = Deck & {
  /** Commander and main deck. */
  cards: number
  colors: Color[]
  problems: DeckProblem[]
}

export type DeckDetail = DeckSummary & { list: DeckCard[] }
