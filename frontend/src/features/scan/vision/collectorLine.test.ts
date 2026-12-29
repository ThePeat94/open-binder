import { describe, expect, it } from 'vitest'
import { lineStylesOf } from './collectorLine.ts'

describe('lineStylesOf', () => {
  it.each([
    [['1993-08-05'], []],
    [['1993-08-05', '2009-07-17'], ['bottom']],
    [['2024-02-23'], ['corner']],
    [
      ['2009-07-17', '2024-02-23'],
      ['corner', 'bottom'],
    ],
  ])('%j → %j', (dates, styles) => {
    expect(lineStylesOf(dates)).toEqual(styles)
  })
})
