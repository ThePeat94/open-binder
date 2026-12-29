import { expect, it } from 'vitest'
import { type Collection, UNSORTED } from '../../../shared/collections.ts'
import { arrangeCollections, type CollectionSort } from './arrange.ts'

const collection = (id: number, name: string, input: Partial<Collection> = {}) =>
  ({ id, name, cards: 1, value: 1, pinned: false, lastAddedAt: null, ...input }) as Collection

const list = [
  collection(1, 'Box 10', { value: 5, cards: 3 }),
  collection(2, 'box 9', { value: 9, lastAddedAt: '2026-01-02' }),
  collection(3, 'Red binder', { pinned: true, value: 1, lastAddedAt: '2026-01-01' }),
  collection(UNSORTED, 'Unsorted'),
]
const ids = (sort: CollectionSort, search = '', collections = list) =>
  arrangeCollections(collections, sort, search).map(({ id }) => id)

it('puts the unsorted cards and then what is pinned before the rest', () => {
  expect(ids('name')).toEqual([UNSORTED, 3, 2, 1])
  expect(ids('value')).toEqual([UNSORTED, 3, 2, 1])
  expect(ids('cards')).toEqual([UNSORTED, 3, 1, 2])
  expect(ids('added')).toEqual([UNSORTED, 3, 2, 1])
})

it('finds collections by a part of the shown name', () => {
  expect(ids('name', ' BOX')).toEqual([2, 1])
  expect(ids('name', 'unsort')).toEqual([UNSORTED])
  expect(ids('name', 'blue')).toEqual([])
})

it('leaves out the place for unsorted cards when it is empty', () => {
  expect(ids('name', '', [collection(UNSORTED, 'Unsorted', { cards: 0 }), collection(1, 'Box', { cards: 0 })])).toEqual(
    [1],
  )
})
