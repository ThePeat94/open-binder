import { type Collection, UNSORTED } from '../../../shared/collections.ts'

export type Measure = 'cards' | 'value'
type Part = Pick<Collection, 'id' | Measure>
/** The collections of one slice. Most slices have a single one. */
export type ShareGroup = { color: string; ids: number[] }
/** `start` and `end` are percentages of the ring. */
export type Slice = ShareGroup & { start: number; end: number }

/** More could no longer be told apart. */
const OWN_SLICES = 7
/** In percent of the ring. Smaller slices are drawn with this size, so that they can be seen and hit. */
const MIN_SWEEP = 1.5

/** In percent, for every collection by its id. All of them are zero when no card has a price. */
export function sharesOf(collections: Part[], measure: Measure): Map<number, number> {
  const total = collections.reduce((sum, collection) => sum + collection[measure], 0)
  return new Map(collections.map(({ id, [measure]: amount }) => [id, total > 0 ? (amount / total) * 100 : 0]))
}

export const addShares = (shares: Map<number, number>, ids: number[]) =>
  ids.reduce((sum, id) => sum + (shares.get(id) ?? 0), 0)

/** Does not depend on the measure, so that the same collections stay together. Empty ones are in no group. */
export function groupCollections(collections: (Part & Pick<Collection, 'color'>)[]): ShareGroup[] {
  const filled = collections.filter(({ cards }) => cards > 0)
  const own = filled.map(({ id }) => id).filter((id) => id !== UNSORTED)
  const [byCards, byValue] = [sharesOf(collections, 'cards'), sharesOf(collections, 'value')]
  const size = (id: number) => Math.max(byCards.get(id) ?? 0, byValue.get(id) ?? 0)
  const smallest = own.length > OWN_SLICES ? own.toSorted((a, b) => size(b) - size(a)).slice(OWN_SLICES - 1) : []
  return [
    ...filled
      .filter(({ id }) => id !== UNSORTED && !smallest.includes(id))
      .map(({ id, color }) => ({ color: `var(--tint-${color})`, ids: [id] })),
    { color: 'var(--tint-rest)', ids: own.filter((id) => smallest.includes(id)) },
    { color: 'var(--tint-gray)', ids: filled.map(({ id }) => id).filter((id) => id === UNSORTED) },
  ].filter(({ ids }) => ids.length > 0)
}

export function toSlices(groups: ShareGroup[], shares: Map<number, number>): Slice[] {
  const drawn = groups
    .map((group) => ({ group, share: addShares(shares, group.ids) }))
    .filter(({ share }) => share > 0)
    .map(({ group, share }) => ({ group, sweep: Math.max(MIN_SWEEP, share) }))
  const sweeps = drawn.reduce((sum, { sweep }) => sum + sweep, 0)
  let end = 0
  return drawn.map(({ group, sweep }) => {
    const start = end
    end += (sweep / sweeps) * 100
    return { ...group, start, end }
  })
}
