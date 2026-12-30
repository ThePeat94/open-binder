import { describe, expect, it } from 'vitest'
import type { CardSummary } from '../../shared/api.ts'
import type { Condition, Finish } from '../../shared/collections.ts'
import type { ListedEntry } from '../collections/groups.ts'
import { fillGaps, isByNumber, type Pocket, type PocketCard, skipEmptyPages, toPockets } from './pockets.ts'

const card = (id: string) => ({ id }) as CardSummary
const entry = (cardId: string, quantity = 1, finish: Finish = 'nonfoil', condition: Condition = 'near_mint') =>
  ({ cardId, card: card(cardId), quantity, finish, condition, language: 'en' }) as ListedEntry
const show = ({ card, note, isMissing, bulk }: PocketCard) =>
  [card.id, note, isMissing && 'missing', bulk && `+${bulk}`].filter(Boolean).join(' ')

describe('toPockets', () => {
  it('puts the foil into the binder and the others into the bulk', () => {
    expect(toPockets([entry('a', 3), entry('a', 1, 'foil'), entry('b')], false).map(show)).toEqual(['a Foil +3', 'b'])
    expect(toPockets([entry('a', 2, 'foil'), entry('a', 3)], false).map(show)).toEqual(['a Foil +4'])
  })

  it('takes the copy in the best condition', () => {
    const played = entry('a', 1, 'nonfoil', 'played')
    expect(toPockets([played, entry('a'), entry('a', 1, 'nonfoil', 'good')], false).map(show)).toEqual(['a +2'])
    expect(toPockets([entry('a'), entry('a', 1, 'foil', 'poor')], false).map(show)).toEqual(['a Foil PO +1'])
  })

  it('can give every copy a pocket', () => {
    expect(toPockets([entry('a', 2), entry('a', 1, 'foil')], true).map(show)).toEqual(['a', 'a', 'a Foil'])
  })
})

const showAll = (pockets: Pocket[]) =>
  pockets.map((pocket) => ('card' in pocket ? show(pocket) : `${pocket.code} ${pocket.place}`))
const placeOf = (cardId: string) => 'abcdefgh'.indexOf(cardId) + 1
const gapAt = (place: number) => ({ code: 'one', place })

describe('fillGaps', () => {
  it('keeps a pocket free for every missing card', () => {
    const missing = (place: number) => ({ card: card('abcd'.charAt(place - 1)), isMissing: true })
    const pockets = toPockets([entry('b', 2), entry('d')], false)
    expect(showAll(fillGaps(pockets, 4, placeOf, missing))).toEqual(['a missing', 'b +1', 'c missing', 'd'])
    expect(showAll(fillGaps(pockets, 4, placeOf, gapAt))).toEqual(['one 1', 'b +1', 'one 3', 'd'])
  })

  it('leaves equal copies beside each other', () => {
    const pockets = toPockets([entry('b', 2)], true)
    expect(showAll(fillGaps(pockets, 3, placeOf, gapAt))).toEqual(['one 1', 'b', 'b', 'one 3'])
  })
})

it('leaves out the pages on which every card is missing', () => {
  const pockets = fillGaps(toPockets([entry('c'), entry('h')], false), 8, placeOf, gapAt)
  expect(showAll(skipEmptyPages(pockets, 2))).toEqual(['c', 'one 4', 'one 7', 'h'])
  expect(showAll(skipEmptyPages(pockets, 3))).toEqual(['one 1', 'one 2', 'c', 'one 7', 'h'])
  expect(skipEmptyPages(pockets, 9)).toEqual(pockets)
})

it('knows gaps only in the order of the numbers', () => {
  const by = (...order: Parameters<typeof isByNumber>[0][number]['by'][]) =>
    isByNumber(order.map((sort) => ({ by: sort, desc: false })))
  expect([by('set', 'number'), by('set', 'number', 'price'), by('set')]).toEqual([true, true, true])
  expect([by('set', 'price'), by('number'), by('color', 'number')]).toEqual([false, false, false])
})
