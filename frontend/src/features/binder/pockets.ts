import { describeCopyShort } from '../../format.ts'
import type { CardSummary } from '../../shared/api.ts'
import { type BinderOrder, CONDITIONS } from '../../shared/collections.ts'
import type { ListedEntry } from '../collections/groups.ts'

export type PocketCard = {
  card: CardSummary
  /** Missing cards have none. */
  entryId?: number
  /** What is special about the copy, for example that it is a foil. */
  note?: string
  isFoil?: boolean
  isMissing?: boolean
  /** How many more copies there are. They have no place in the binder. */
  bulk?: number
}

/** A gap for a card that is not loaded yet. */
export type UnknownGap = { code: string; place: number }
export type Pocket = PocketCard | UnknownGap

export const cardIn = (pocket: Pocket | null | undefined) => (pocket && 'card' in pocket ? pocket : undefined)

/** A pocket for every printing in the order of the entries. It gets the foil, otherwise the copy in the best condition. */
export function toPockets(entries: ListedEntry[], eachCopy: boolean): PocketCard[] {
  if (eachCopy) return entries.flatMap((entry) => Array<PocketCard>(entry.quantity).fill(toPocket(entry)))
  const cards = Map.groupBy(entries, ({ cardId }) => cardId)
  return entries.flatMap((entry) => {
    const copies = cards.get(entry.cardId) ?? []
    const bulk = copies.reduce((sum, { quantity }) => sum + quantity, -1)
    return entry === pickBest(copies) ? { ...toPocket(entry), bulk } : []
  })
}

/** The copy for the binder. Of equally good ones it is the first. */
export const pickBest = (copies: ListedEntry[]): ListedEntry | undefined =>
  copies.reduce<ListedEntry | undefined>((best, entry) => (best && !isBetter(entry, best) ? best : entry), undefined)

const toPocket = (entry: ListedEntry): PocketCard => ({
  card: entry.card,
  entryId: entry.id,
  note: describeCopyShort(entry, { unusualOnly: true }),
  isFoil: isFoil(entry),
})

const isFoil = ({ finish }: ListedEntry) => finish !== 'nonfoil'
export const isBetter = (one: ListedEntry, other: ListedEntry) =>
  isFoil(one) === isFoil(other) ? CONDITIONS.indexOf(one.condition) < CONDITIONS.indexOf(other.condition) : isFoil(one)

/** Whether every card has a fixed place, so that a missing one leaves a gap. */
export const isByNumber = ([first, second]: BinderOrder[]) => first?.by === 'set' && (!second || second.by === 'number')

/** Keeps a pocket free for every card of the set that is missing. The first place is 1. */
export function fillGaps(
  pockets: PocketCard[],
  size: number,
  placeOf: (cardId: string) => number | undefined,
  gapAt: (place: number) => Pocket,
): Pocket[] {
  const owned = Map.groupBy(pockets, ({ card }) => placeOf(card.id))
  return Array.from({ length: size }, (_, index) => owned.get(index + 1) ?? gapAt(index + 1)).flat()
}

/** Leaves out what would be a page without any card of the user. */
export function skipEmptyPages(pockets: Pocket[], pocketsPerPage: number): Pocket[] {
  const isOwned = (pocket: Pocket) => 'card' in pocket && !pocket.isMissing
  return Array.from({ length: Math.ceil(pockets.length / pocketsPerPage) }, (_, page) =>
    pockets.slice(page * pocketsPerPage, (page + 1) * pocketsPerPage),
  )
    .filter((page) => page.some(isOwned))
    .flat()
}
