import { expect, it } from 'vitest'
import type { SetInfo } from '../../../shared/api.ts'
import { listStarted, matchesSet } from './progress.ts'

const set = (code: string, owned: number, cards: number): SetInfo => ({
  code,
  name: `Set ${code}`,
  releasedAt: '2024-08-02',
  cards,
  owned,
  cover: null,
})

it('starts with the fullest sets, but not with tiny ones', () => {
  const sets = [set('new', 0, 300), set('tiny', 1, 1), set('half', 150, 300), set('full', 40, 40), set('few', 20, 300)]
  expect(listStarted(sets).map(({ code }) => code)).toEqual(['full', 'half', 'few', 'tiny'])
})

it('finds sets by a part of the name or by the whole code', () => {
  expect(matchesSet(set('blb', 0, 1), ' BLB ')).toBe(true)
  expect(matchesSet(set('blb', 0, 1), 'set')).toBe(true)
  expect(matchesSet(set('pmkm', 0, 1), 'mkm!')).toBe(false)
})
