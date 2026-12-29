import { expect, it } from 'vitest'
import { valueTrend } from './trend.ts'

const day = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10)

it('compares with the value 30 days ago', () => {
  expect(valueTrend({ days: [day(1), day(11), day(41)], values: [10, 100, 125] })).toEqual({ percent: 25, days: 30 })
})

it('compares with the first day that is known when that is not so long ago', () => {
  expect(valueTrend({ days: [day(1), day(6)], values: [100, 90] })).toEqual({ percent: expect.closeTo(-10), days: 5 })
})

it('says nothing without a change or without prices', () => {
  expect(valueTrend({ days: [day(1), day(6)], values: [100, 100.01] })).toBeNull()
  expect(valueTrend({ days: [day(1)], values: [100] })).toBeNull()
  expect(valueTrend({ days: [day(1), day(2)], values: [0, 5] })).toBeNull()
  expect(valueTrend({ days: [], values: [] })).toBeNull()
})
