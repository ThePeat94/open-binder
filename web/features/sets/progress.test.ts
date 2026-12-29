import { expect, it } from 'vitest'
import type { SetInfo } from '../../../shared/api.ts'
import { listStarted, matchesSet } from './progress.ts'

const set = (code: string, owned: number, cards: number): SetInfo => ({
  code,
  name: `Set ${code}`,
  releasedAt: '2024-08-02',
  release: { code, name: `Set ${code}`, releasedAt: '2024-08-02' },
  cards,
  owned,
  cover: null,
})

it('starts with the sets that have the most cards, and among them with the ones that lack the fewest', () => {
  const sets = [
    set('new', 0, 300),
    set('tiny', 1, 1),
    set('large', 20, 300),
    set('most', 150, 300),
    set('small', 20, 40),
  ]
  expect(listStarted(sets).map(({ code }) => code)).toEqual(['most', 'small', 'large', 'tiny'])
})

it('finds sets by a part of the name or by the whole code', () => {
  expect(matchesSet(set('blb', 0, 1), ' BLB ')).toBe(true)
  expect(matchesSet(set('blb', 0, 1), 'set')).toBe(true)
  expect(matchesSet(set('pmkm', 0, 1), 'mkm!')).toBe(false)
})
