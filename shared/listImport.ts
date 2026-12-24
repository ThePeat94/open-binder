import { z } from 'zod'
import { newEntrySchema } from './collections.ts'
import type { Message } from './messages.ts'

export const listInputSchema = z.object({
  /** A CSV file of another app, or a list with one card per line. */
  text: z.string(),
  /**
   * The collection for all cards, by number, or by name when it may be new. Without one every folder of the file becomes a
   * collection of the same name.
   */
  to: z.union([z.number().int(), z.string().trim().min(1).max(80)]).nullable(),
  /** The `id` of each folder to import. Null chooses those that hold cards the person owns. */
  folders: z.array(z.string()).nullable(),
  /** Counts copies that are already in the collection, so that importing a file again adds nothing twice. */
  onlyMissing: z.boolean(),
})
export type ListInput = z.infer<typeof listInputSchema>

export type ListFolder = { id: string; name: string; kind: string; cards: number; isChosen: boolean }

export type ListProblem = { line: number; text: string; message: Message; added: boolean }

export type ListPreview = {
  /** The app that wrote the file, if its columns show that. */
  source: string | null
  /** Empty when the file does not sort its cards into folders. */
  folders: ListFolder[]
  /** Copies in the chosen folders, and how many of them are already in the collection where they would go. */
  cards: number
  present: number
  problems: ListProblem[]
}

/** What an import has added, which is all it takes to undo it. */
export const listResultSchema = z.object({
  copies: z.array(newEntrySchema.extend({ collectionId: z.number().int() })),
  created: z.array(z.number().int()),
})
export type ListResult = z.output<typeof listResultSchema>
