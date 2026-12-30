import { expect, it } from 'vitest'
import { fillBinders, fitPages, layPages, pageAfter, pagesBeside, sheetOf, turnsTo } from './pages.ts'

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

it('gives every binder all its sheets', () => {
  const sizes = [0, 1, 3, 4, 5].map((pages) => fillBinders(Array<null[]>(pages).fill([null]), 1, 2).length)
  expect(sizes).toEqual([4, 4, 4, 4, 8])
  expect([0, 1, 3].map((pages) => fillBinders(Array<null[]>(pages).fill([null]), 1, 0).length)).toEqual([1, 1, 3])
  expect(fillBinders([['a', 'b']], 2, 1)).toEqual([
    ['a', 'b'],
    [null, null],
  ])
})

it('counts the front and the back of every sheet', () => {
  expect([1, 2, 3].map(sheetOf)).toEqual([
    { sheet: 1, isBack: false },
    { sheet: 1, isBack: true },
    { sheet: 2, isBack: false },
  ])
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
