import type { Entry } from '../../shared/collections.ts'

/** The copies of the open printing apart from the others, both starting with the collection whose page is open. */
export function splitEntries(entries: Entry[], cardId: string, collectionId: number | undefined) {
  const isHere = (entry: Entry) => Number(entry.collectionId === collectionId)
  const sorted = entries.toSorted((a, b) => isHere(b) - isHere(a))
  return {
    thisPrinting: sorted.filter((entry) => entry.cardId === cardId),
    otherPrintings: sorted.filter((entry) => entry.cardId !== cardId),
  }
}
