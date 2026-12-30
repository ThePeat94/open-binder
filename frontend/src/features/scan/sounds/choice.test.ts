import { describe, expect, it } from 'vitest'
import type { ScannedCard, SessionRow } from '../rows.ts'
import { mayRing, valueSoundAfterReading, valueSoundOf } from './choice.ts'

const priced = (nonfoil: number | null, foil: number | null = null) =>
  ({ id: 'card', prices: { nonfoil, foil, etched: null } }) as ScannedCard
const row = (price: number | null, changes: Partial<SessionRow> = {}): SessionRow => ({
  id: 1,
  card: priced(price),
  printings: [],
  isCertain: true,
  isReading: false,
  finish: 'nonfoil',
  language: 'en',
  condition: 'near_mint',
  quantity: 1,
  ...changes,
})

describe('the sound for the value', () => {
  it.each([
    [0.99, null],
    [1, 'good'],
    [4.99, 'good'],
    [5, 'better'],
    [19.99, 'better'],
    [20, 'best'],
    [900, 'best'],
  ])('of a card for €%s is %s', (price, sound) => {
    expect(valueSoundOf(row(price))).toBe(sound)
  })

  it('counts one copy in the finish that the bar shows', () => {
    const card = priced(2, 30)
    expect(valueSoundOf(row(2, { card, quantity: 20 }))).toBe('good')
    expect(valueSoundOf(row(2, { card, finish: 'foil' }))).toBe('best')
  })

  it('is missing without a price and for a guessed printing', () => {
    expect(valueSoundOf(row(null))).toBeNull()
    expect(valueSoundOf(row(30, { isCertain: false }))).toBeNull()
  })
})

describe('after the small print was read', () => {
  const guessed = row(0.5, { isCertain: false, isReading: true })
  const later = [2, 3, 4].map((id) => row(0.1, { id }))

  it('tells the value of the printing, also when two later cards have come', () => {
    expect(valueSoundAfterReading([guessed], row(6))).toBe('better')
    expect(valueSoundAfterReading([...later.slice(0, 2), guessed], row(6))).toBe('better')
  })

  it('says nothing when the number was not readable', () => {
    expect(valueSoundAfterReading([guessed], row(6, { isCertain: false }))).toBeNull()
  })

  it('does not repeat the sound of a printing that was certain at once', () => {
    expect(valueSoundAfterReading([row(6, { isReading: true })], row(6))).toBeNull()
  })

  it('leaves out a card that is no longer on the screen or was taken back', () => {
    expect(valueSoundAfterReading([...later, guessed], row(6))).toBeNull()
    expect(valueSoundAfterReading(later, row(6))).toBeNull()
  })
})

it('lets only a better sound cut off one that has just begun', () => {
  const ringing = { sound: 'better', since: 10 } as const
  expect(mayRing('good', null, 10)).toBe(true)
  expect(mayRing('good', ringing, 10.2)).toBe(false)
  expect(mayRing('better', ringing, 10.2)).toBe(false)
  expect(mayRing('best', ringing, 10.2)).toBe(true)
  expect(mayRing('good', ringing, 10.8)).toBe(true)
})
