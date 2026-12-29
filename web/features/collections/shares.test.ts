import { describe, expect, it } from 'vitest'
import { COLLECTION_COLORS, UNSORTED } from '../../../shared/collections.ts'
import { groupCollections, type Measure, sharesOf, toSlices } from './shares.ts'

/** Collections with the ids 1, 2, 3 and so on, in teal, amber, blue and so on. */
const collections = (...amounts: [cards: number, value: number][]) =>
  amounts.map(([cards, value], index) => ({
    id: index + 1,
    color: COLLECTION_COLORS[index % 8] ?? 'gray',
    cards,
    value,
  }))
const unsorted = (cards: number, value: number) => ({ id: UNSORTED, color: 'gray' as const, cards, value })

type Collections = Parameters<typeof groupCollections>[0]
const slicesOf = (all: Collections, measure: Measure) => toSlices(groupCollections(all), sharesOf(all, measure))
const sweeps = (all: Collections, measure: Measure) => slicesOf(all, measure).map(({ start, end }) => end - start)

describe('sharesOf', () => {
  it('measures cards or value', () => {
    const all = [...collections([30, 0], [50, 90]), unsorted(20, 10)]
    expect([...sharesOf(all, 'cards')]).toEqual([
      [1, 30],
      [2, 50],
      [UNSORTED, 20],
    ])
    expect([...sharesOf(all, 'value').values()]).toEqual([0, 90, 10])
  })

  it('is zero when nothing has a price', () => {
    expect([...sharesOf(collections([3, 0], [4, 0]), 'value').values()]).toEqual([0, 0])
  })
})

describe('groupCollections', () => {
  it('draws every collection with cards in its color', () => {
    expect(groupCollections([...collections([5, 1], [0, 0], [2, 8]), unsorted(4, 4)])).toEqual([
      { color: 'var(--tint-teal)', ids: [1] },
      { color: 'var(--tint-blue)', ids: [3] },
      { color: 'var(--tint-gray)', ids: [UNSORTED] },
    ])
  })

  it('combines the smallest ones when there are more than seven', () => {
    const seven = collections([9, 0], [8, 0], [1, 0], [6, 0], [2, 0], [5, 0], [7, 0])
    expect(groupCollections(seven)).toHaveLength(7)
    const groups = groupCollections([...seven, { id: 8, color: 'pink', cards: 3, value: 0 }, unsorted(1, 0)])
    expect(groups.map(({ ids }) => ids)).toEqual([[1], [2], [4], [6], [7], [8], [3, 5], [UNSORTED]])
    expect(groups.at(-2)?.color).toBe('var(--tint-rest)')
  })

  it('does not hide a few expensive cards among the small collections', () => {
    const all = collections([90, 1], [80, 1], [70, 1], [60, 1], [50, 1], [40, 1], [30, 1], [1, 500])
    expect(groupCollections(all).find(({ ids }) => ids.includes(8))?.ids).toEqual([8])
  })
})

describe('toSlices', () => {
  it('fills the ring without gaps', () => {
    const slices = slicesOf([...collections([1, 0], [1, 0]), unsorted(2, 0)], 'cards')
    expect(slices.map(({ start, end }) => [start, end])).toEqual([
      [0, 25],
      [25, 50],
      [50, 100],
    ])
  })

  it('leaves out what is worth nothing', () => {
    expect(slicesOf(collections([4, 0], [4, 7]), 'value')).toEqual([
      { color: 'var(--tint-amber)', ids: [2], start: 0, end: 100 },
    ])
    expect(slicesOf(collections([4, 0], [4, 0]), 'value')).toEqual([])
  })

  it('keeps tiny slices visible next to a huge one', () => {
    const [huge, ...tiny] = sweeps(collections([100_000, 0], [1, 0], [2, 0], [3, 0]), 'cards')
    expect(huge).toBeGreaterThan(95)
    for (const sweep of tiny) expect(sweep).toBeGreaterThan(1.4)
  })

  it('draws the combined collections as one slice', () => {
    const all = collections(...Array.from({ length: 12 }, (): [number, number] => [10, 1]))
    expect(sweeps(all, 'cards').map(Math.round)).toEqual([8, 8, 8, 8, 8, 8, 50])
  })
})
