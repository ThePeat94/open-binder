import type { DatedCopy } from './collections.ts'
import type { Message } from './messages.ts'

export type ListInput = {
  /** A CSV file of another app, or a list with one card per line. */
  text: string
  /**
   * The collection for all cards, by number, or by name when it may be new. Without one every folder of the file becomes a
   * collection of the same name.
   */
  to: number | string | null
  /** The `id` of each folder to import. Null chooses those that hold cards the person owns. */
  folders: string[] | null
  /** Counts copies that are already in the collection, so that importing a file again adds nothing twice. */
  onlyMissing: boolean
}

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
  /** How many of the present copies get an earlier date from the file. */
  redated: number
  problems: ListProblem[]
}

/** What an import has changed, which is all it takes to undo it. */
export type ListResult = {
  copies: DatedCopy[]
  /** These were already there and got the date from the file. */
  redated: (DatedCopy & { before: string })[]
  created: number[]
}
