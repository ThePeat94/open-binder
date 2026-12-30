import { expect, it } from 'vitest'
import { fitPages, layPages, pageAfter, pagesBeside, turnsTo } from './pages.ts'

const groups = [
  ['a', 'b', 'c', 'd', 'e'],
  ['x', 'y'],
]

it('starts every group on a new page', () => {
  expect(layPages(groups, 4, true)).toEqual({
    pages: [
      ['a', 'b', 'c', 'd'],
      ['e', null, null, null],
      ['x', 'y', null, null],
    ],
    starts: [1, 3],
  })
})

it('leaves no pocket empty when the groups may share a page', () => {
  expect(layPages(groups, 4, false)).toEqual({
    pages: [
      ['a', 'b', 'c', 'd'],
      ['e', 'x', 'y', null],
    ],
    starts: [1, 2],
  })
})

it('adds no empty page after a full one', () => {
  expect(layPages([['a', 'b'], ['c']], 2, true).pages).toEqual([
    ['a', 'b'],
    ['c', null],
  ])
  expect(layPages([['a', 'b'], ['c']], 1, false).starts).toEqual([1, 3])
  expect(layPages([], 9, true)).toEqual({ pages: [], starts: [] })
})

it('shows two pages like an open binder', () => {
  expect([0, 1, 2, 3, 4].map((page) => pagesBeside(page, true))).toEqual([
    [0, 1],
    [0, 1],
    [2, 3],
    [2, 3],
    [4, 5],
  ])
  expect([0, 1, 3].map((page) => pagesBeside(page, false))).toEqual([[1], [1], [3]])
})

it('counts the turns from the start', () => {
  expect([0, 1, 2, 5].map((page) => turnsTo(page, true))).toEqual([0, 0, 1, 2])
  expect([0, 1, 2, 5].map((page) => turnsTo(page, false))).toEqual([0, 0, 1, 4])
  for (const isSpread of [true, false]) expect(turnsTo(pageAfter(3, isSpread), isSpread)).toBe(3)
})

it('shows one page on a phone and two where they fit', () => {
  const phone = fitPages({ width: 380, height: 580 }, 3, 3)
  expect(phone.isSpread).toBe(false)
  expect(phone.card).toBeGreaterThan(90)
  expect(fitPages({ width: 1160, height: 700 }, 3, 3).isSpread).toBe(true)
  // Beside an open card.
  expect(fitPages({ width: 630, height: 700 }, 3, 3).isSpread).toBe(false)
})

it('keeps the cards recognizable on a low screen', () => {
  expect(fitPages({ width: 800, height: 200 }, 3, 3)).toEqual({ card: 68, isSpread: true })
})
