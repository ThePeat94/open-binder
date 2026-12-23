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

export type Deck = { id: number; name: string; format: Format | null; updatedAt: string }

export type DeckCard = {
  section: Section
  quantity: number
  /** The chosen printing with its own price, while `owned` counts copies of any printing. */
  card: CardSummary
  manaValue: number
  colorIdentity: Color[]
}

export type DeckSummary = Deck & {
  /** Commander and main deck. */
  cards: number
  colors: Color[]
}

export type DeckDetail = DeckSummary & { list: DeckCard[] }
