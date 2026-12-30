import { expect, it } from 'vitest'
import { type Entry, UNSORTED } from '../../shared/collections.ts'
import { splitEntries } from './splitEntries.ts'

const entry = (id: number, cardId: string, collectionId: number) => ({ id, cardId, collectionId }) as Entry

const entries = [
  entry(1, 'old', 1),
  entry(2, 'new', 1),
  entry(3, 'old', 2),
  entry(4, 'new', 2),
  entry(5, 'new', 2),
  entry(6, 'new', UNSORTED),
]
const split = (cardId: string, collectionId?: number) => {
  const { thisPrinting, otherPrintings } = splitEntries(entries, cardId, collectionId)
  return [thisPrinting.map(({ id }) => id), otherPrintings.map(({ id }) => id)]
}

it('starts with the open collection and keeps the order otherwise', () => {
  expect(split('new', 2)).toEqual([
    [4, 5, 2, 6],
    [3, 1],
  ])
  expect(split('new', UNSORTED)).toEqual([
    [6, 2, 4, 5],
    [1, 3],
  ])
})

it('keeps the order when no collection is open', () => {
  expect(split('new')).toEqual([
    [2, 4, 5, 6],
    [1, 3],
  ])
})

it('knows printings that are not owned', () => {
  expect(split('other', 2)).toEqual([[], [3, 4, 5, 1, 2, 6]])
})
