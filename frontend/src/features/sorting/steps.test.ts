import { describe, expect, it } from 'vitest'
import type { CardSummary } from '../../shared/api.ts'
import type { Binder, Condition, Finish } from '../../shared/collections.ts'
import { describePlace } from '../binder/places.ts'
import type { ListedEntry } from '../collections/groups.ts'
import { findShift, planSorting, type Step } from './steps.ts'

type Copies = { quantity?: number; toSort?: number; finish?: Finish; condition?: Condition }

/** A card is written as its set and its number in the set, for example `a3`. Every set has five cards. */
function binderWith(cards: [name: string, copies?: Copies][], change: Partial<Binder> = {}): Binder {
  const sets: Binder['sets'] = {}
  const entries = cards.map(([name, copies = {}], index) => {
    const { quantity = 1, finish = 'nonfoil', condition = 'near_mint' } = copies
    const code = name.charAt(0)
    sets[code] ??= { cards: 5, places: {} }
    sets[code].places[name] = Number(name.slice(1))
    const card = { id: name, setName: `Set ${code}` } as CardSummary
    const copy = { cardId: name, finish, language: 'en', condition, quantity, toSort: copies.toSort ?? quantity }
    return { ...copy, id: index + 1, card, group: code } as ListedEntry
  })
  return {
    columns: 2,
    rows: 1,
    sheets: 10,
    order: [
      { by: 'set', desc: false },
      { by: 'number', desc: false },
    ],
    newPages: true,
    eachCopy: false,
    gaps: true,
    emptyPages: true,
    entries,
    sets,
    ...change,
  }
}

const show = ({ entry, cards, place, replaced, spare }: Step) =>
  [
    `${cards}×`,
    entry.cardId,
    entry.finish === 'foil' && 'foil',
    place && `in ${place.pocket}`,
    replaced && `for ${replaced.finish} ${replaced.condition}`,
    spare > 0 && `+${spare}`,
  ]
    .filter(Boolean)
    .join(' ')
const plan = (binder: Binder) => {
  const { bulk, stops } = planSorting(binder)
  return { bulk: bulk.map(show), stops: stops.map(({ name, group, steps }) => [name, group, ...steps.map(show)]) }
}

describe('planSorting', () => {
  it('leads through the binder from the first page to the last', () => {
    const binder = binderWith([['a4'], ['a5', { toSort: 0 }], ['b1'], ['b2'], ['b5']])
    expect(plan(binder)).toEqual({
      bulk: [],
      stops: [
        ['Sheet 1 back', 'Set a', '1× a4 in 2'],
        ['Sheet 2 back', 'Set b', '1× b1 in 1', '1× b2 in 2'],
        ['Sheet 3 back', 'Set b', '1× b5 in 1'],
      ],
    })
  })

  it('puts only the best copy into the pocket', () => {
    const { bulk, stops } = plan(
      binderWith([
        ['a1', { quantity: 3 }],
        ['a1', { finish: 'foil' }],
        ['a2', { quantity: 2 }],
      ]),
    )
    expect(bulk).toEqual([])
    expect(stops).toEqual([['Sheet 1 front', 'Set a', '4× a1 foil in 1 +3', '2× a2 in 2 +1']])
  })

  it('swaps the copy in the pocket for a better one', () => {
    const foil = binderWith([
      ['a1', { quantity: 2, toSort: 0 }],
      ['a1', { finish: 'foil' }],
    ])
    expect(plan(foil).stops).toEqual([['Sheet 1 front', 'Set a', '1× a1 foil in 1 for nonfoil near_mint']])
    const played: Copies = { condition: 'played', toSort: 0 }
    expect(
      plan(
        binderWith([
          ['a1', played],
          ['a1', { quantity: 2 }],
        ]),
      ).stops,
    ).toEqual([['Sheet 1 front', 'Set a', '2× a1 in 1 for nonfoil played +1']])
  })

  it('sends what is no better straight into the bulk', () => {
    const more: [string, Copies] = ['a1', { quantity: 3, toSort: 2 }]
    const worse: [string, Copies] = ['a1', { condition: 'poor' }]
    expect(plan(binderWith([more, worse, ['a2']]))).toEqual({
      bulk: ['2× a1', '1× a1'],
      stops: [['Sheet 1 front', 'Set a', '1× a2 in 2']],
    })
    expect(plan(binderWith([['a1', { finish: 'foil', toSort: 0 }], ['a1']]))).toEqual({ bulk: ['1× a1'], stops: [] })
  })

  it('can give every copy a pocket', () => {
    const binder = binderWith([['a1', { quantity: 3, toSort: 2 }], ['a2']], { eachCopy: true })
    expect(plan(binder)).toEqual({
      bulk: [],
      stops: [
        ['Sheet 1 front', 'Set a', '2× a1 in 2'],
        ['Sheet 1 back', 'Set a', '1× a2 in 2'],
      ],
    })
  })

  it('has nothing to do when everything is in its place', () => {
    expect(planSorting(binderWith([['a1', { toSort: 0 }]]))).toEqual({ bulk: [], stops: [] })
  })
})

describe('findShift', () => {
  const shiftIn = (binder: Binder) => {
    const shift = findShift(binder)
    return shift && [shift.cards, shift.entry.cardId, describePlace(shift.from), describePlace(shift.to)]
  }
  const old = { toSort: 0 }

  it('knows which cards move on because of a new set', () => {
    expect(shiftIn(binderWith([['a1', old], ['b1'], ['c1', old], ['c3', old]]))).toEqual([
      2,
      'c1',
      'Sheet 2 back, pocket 1',
      'Sheet 4 front, pocket 1',
    ])
  })

  it('says nothing when all places stay', () => {
    expect(shiftIn(binderWith([['a1', old], ['a2'], ['a1', { finish: 'foil' }], ['b1']]))).toBeUndefined()
    expect(shiftIn(binderWith([['a1'], ['b1']]))).toBeUndefined()
  })
})
