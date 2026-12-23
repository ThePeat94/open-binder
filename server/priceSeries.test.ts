import { describe, expect, it } from 'vitest'
import { appendPrice, packPrices, pricesOn, toCents, toDate, toDay, unpackPrices } from './priceSeries.ts'

const changes = [
  { day: 20_810, cents: 5 },
  { day: 20_811, cents: 0 },
  { day: 20_815, cents: null },
  { day: 21_400, cents: 3_376_847 },
  { day: 21_401, cents: 1 },
]

describe('packPrices', () => {
  it('returns exactly what was stored', () => {
    expect(unpackPrices(packPrices(changes))).toEqual(changes)
    expect(unpackPrices(packPrices([]))).toEqual([])
  })

  it('needs two bytes for a usual daily change', () => {
    const daily = Array.from({ length: 101 }, (_, index) => ({ day: 20_810 + index, cents: 200 + (index % 7) }))
    const first = packPrices(daily.slice(0, 1)) as Uint8Array
    expect((packPrices(daily) as Uint8Array).length - first.length).toBe(200)
  })
})

describe('appendPrice', () => {
  it('only adds a price that changed', () => {
    const start = appendPrice([], 10, 100)
    expect(appendPrice(start, 11, 100)).toEqual([{ day: 10, cents: 100 }])
    expect(appendPrice(start, 11, null)).toEqual([
      { day: 10, cents: 100 },
      { day: 11, cents: null },
    ])
    expect(appendPrice([], 10, null)).toEqual([])
  })

  it('replaces the price of the same day', () => {
    const twoDays = appendPrice(appendPrice([], 10, 100), 11, 120)
    expect(appendPrice(twoDays, 11, 130).at(-1)).toEqual({ day: 11, cents: 130 })
    expect(appendPrice(twoDays, 11, 100)).toEqual([{ day: 10, cents: 100 }])
  })
})

it('reads the price of any day', () => {
  expect(pricesOn(changes, [20_809, 20_810, 20_812, 20_815, 21_399, 21_402])).toEqual([null, 5, 0, null, null, 1])
})

it('counts days in UTC and prices in whole cents', () => {
  expect(toDate(toDay('2026-12-23T23:30:00+00:00'))).toBe('2026-12-23')
  expect(toCents(0.29)).toBe(29)
})
