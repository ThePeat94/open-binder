import { expect, it } from 'vitest'
import type { SetInfo } from '../../../shared/api.ts'
import { findReleases, groupReleases, listStarted, shortName } from './releases.ts'

const FRACTURE = { code: 'fra', name: 'Reality Fracture', releasedAt: '2026-10-02' }

const set = (code: string, owned: number, cards: number, details: Partial<SetInfo> = {}): SetInfo => ({
  code,
  name: `Set ${code}`,
  releasedAt: '2024-08-02',
  release: { code, name: `Set ${code}`, releasedAt: '2024-08-02' },
  cards,
  owned,
  cover: null,
  ...details,
})
const main = set('fra', 20, 462, { name: 'Reality Fracture', release: FRACTURE })
const commander = set('frc', 40, 103, { name: 'Reality Fracture Commander', release: FRACTURE })
const tokens = set('tfrc', 0, 17, { name: 'Reality Fracture Commander Tokens', release: FRACTURE })

const describe = (sets: SetInfo[], search = '') =>
  findReleases(groupReleases(sets), search).map(({ name, hits }) => [name, ...hits.map(({ code }) => code)].join(' '))

it('counts the cards of all sets of a release', () => {
  expect(groupReleases([main, commander, tokens, set('blb', 5, 300)])).toMatchObject([
    { name: 'Reality Fracture', main, others: [commander, tokens], owned: 60 },
    { name: 'Set blb', others: [], owned: 5 },
  ])
})

it('names a release after its main set, also when that has no printed cards', () => {
  expect(describe([commander, tokens])).toEqual(['Reality Fracture'])
  expect(describe([commander])).toEqual(['Reality Fracture Commander'])
})

it('starts with the releases that have the most cards, and among them with the ones that lack the fewest', () => {
  const sets = [
    main,
    commander,
    set('new', 0, 300),
    set('tiny', 1, 1),
    set('large', 20, 300),
    set('most', 150, 300),
    set('small', 20, 40),
  ]
  const started = listStarted(groupReleases(sets))
  expect(started.map((release) => release.main.code)).toEqual(['most', 'fra', 'small', 'large', 'tiny'])
})

it('finds releases by a part of a name or by a whole code and tells which of the other sets matched', () => {
  const sets = [main, commander, tokens, set('blb', 0, 1)]
  expect(describe(sets, ' FRA ')).toEqual(['Reality Fracture'])
  expect(describe(sets, 'reality')).toEqual(['Reality Fracture'])
  expect(describe(sets, 'frc')).toEqual(['Reality Fracture frc'])
  expect(describe(sets, 'Commander')).toEqual(['Reality Fracture frc tfrc'])
  expect(describe(sets, 'fr')).toEqual(['Reality Fracture'])
  expect(describe(sets, 'rc')).toEqual([])
})

it.each([
  ['Reality Fracture Commander', 'Commander'],
  ['reality fracture: Art Series', 'Art Series'],
  ['Reality Fractured', 'Reality Fractured'],
  ['Reality Fracture', 'Reality Fracture'],
  ['Breaking News', 'Breaking News'],
])('shortens %j to %j', (name, short) => {
  expect(shortName({ ...main, name })).toBe(short)
})
