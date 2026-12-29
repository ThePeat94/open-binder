import { expect, it } from 'vitest'
import { groupEntries, type ListedEntry } from './groups.ts'

const entry = (id: number, group: string | null) => ({ id, group }) as ListedEntry
const shape = (pages: Parameters<typeof groupEntries>[0]) =>
  groupEntries(pages).map(({ key, cards, entries }) => [key, cards, entries.map(({ id }) => id)])

it('continues a group in the next page and counts the cards that are not loaded yet', () => {
  const groups = { creature: 90, land: 12 }
  const first = { groups, entries: [entry(1, 'creature'), entry(2, 'creature')] }
  expect(shape([first])).toEqual([['creature', 90, [1, 2]]])
  expect(shape([first, { groups, entries: [entry(3, 'creature'), entry(4, 'land')] }])).toEqual([
    ['creature', 90, [1, 2, 3]],
    ['land', 12, [4]],
  ])
})

it('keeps a list without groups in one piece', () => {
  expect(shape([{ groups: {}, entries: [entry(1, null), entry(2, null)] }])).toEqual([[null, 0, [1, 2]]])
  expect(shape([{ groups: {}, entries: [] }])).toEqual([])
})
