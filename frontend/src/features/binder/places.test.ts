import { describe, expect, it } from 'vitest'
import type { CardSummary } from '../../shared/api.ts'
import type { Binder, Finish } from '../../shared/collections.ts'
import type { ListedEntry } from '../collections/groups.ts'
import { describePlace, findPlaces } from './places.ts'

const settings = {
  columns: 2,
  rows: 1,
  sheets: 0,
  order: [
    { by: 'set', desc: false },
    { by: 'number', desc: false },
  ],
  newPages: true,
  eachCopy: false,
  gaps: true,
  emptyPages: false,
} satisfies Partial<Binder>

/** A card is written as its set and its number in the set, for example `a3`. Every set has five cards. */
function binderWith(cards: [name: string, quantity?: number, finish?: Finish][], change: Partial<Binder> = {}) {
  const sets: Binder['sets'] = {}
  const entries = cards.map(([name, quantity = 1, finish = 'nonfoil'], index) => {
    const code = name.charAt(0)
    sets[code] ??= { cards: 5, places: {} }
    sets[code].places[name] = Number(name.slice(1))
    const card = { id: name, setName: code } as CardSummary
    const copy = { cardId: name, quantity, finish, language: 'en', condition: 'near_mint' }
    return { ...copy, id: index + 1, card, group: code } as ListedEntry
  })
  return { ...settings, entries, sets, ...change }
}
const placesIn = (binder: Binder) =>
  [...findPlaces(binder).values()].map((places) => places.map(describePlace).join(' and ') || 'bulk')

describe('findPlaces', () => {
  it('counts the gaps and the pages of every set', () => {
    const binder = binderWith([['a2'], ['a5'], ['b1']])
    expect(placesIn(binder)).toEqual(['Sheet 1 front, pocket 2', 'Sheet 1 back, pocket 1', 'Sheet 2 front, pocket 1'])
    expect(placesIn({ ...binder, emptyPages: true })).toEqual([
      'Sheet 1 front, pocket 2',
      'Sheet 2 front, pocket 1',
      'Sheet 2 back, pocket 1',
    ])
    expect(placesIn({ ...binder, gaps: false, newPages: false })).toEqual([
      'Sheet 1 front, pocket 1',
      'Sheet 1 front, pocket 2',
      'Sheet 1 back, pocket 1',
    ])
  })

  it('names the binder only when there are several', () => {
    const binder = binderWith([['a2'], ['b1'], ['c1'], ['c4']], { emptyPages: true })
    expect(placesIn({ ...binder, sheets: 5 })).toEqual([
      'Sheet 1 front, pocket 2',
      'Sheet 2 back, pocket 1',
      'Sheet 4 front, pocket 1',
      'Sheet 4 back, pocket 2',
    ])
    expect(placesIn({ ...binder, sheets: 3 })).toEqual([
      'Binder 1, sheet 1 front, pocket 2',
      'Binder 1, sheet 2 back, pocket 1',
      'Binder 2, sheet 1 front, pocket 1',
      'Binder 2, sheet 1 back, pocket 2',
    ])
  })

  it('knows which copies are for the bulk', () => {
    const binder = binderWith([['a1', 3], ['a1', 1, 'foil'], ['a2']])
    expect(placesIn(binder)).toEqual(['bulk', 'Sheet 1 front, pocket 1', 'Sheet 1 front, pocket 2'])
    expect(placesIn({ ...binder, eachCopy: true })).toEqual([
      'Sheet 1 front, pocket 1 and Sheet 1 front, pocket 2 and Sheet 1 back, pocket 1',
      'Sheet 1 back, pocket 2',
      'Sheet 2 front, pocket 1',
    ])
  })
})
