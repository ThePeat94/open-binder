import { describe, expect, it } from 'vitest'
import { dayTicks, layoutChart, splitLine, valueTicks } from './chartScale.ts'

describe('layoutChart', () => {
  const layout = (values: (number | null)[][], formatTicks = (ticks: number[]) => ticks.map((tick) => `${tick} €`)) =>
    layoutChart({
      days: [100, 101, 110],
      series: values.map((values, index) => ({ label: `Series ${index}`, color: 'red', values })),
      unit: { parts: 100, formatTicks },
      width: 300,
      height: 200,
    })

  it('puts the days beside each other by their date, from the longest label to the right edge', () => {
    const { left, right, dayPositions, dayLabels } = layout([[10, 20, 15]])
    expect([left, right]).toEqual([40, 292])
    expect(dayPositions.map(Math.round)).toEqual([40, 65, 292])
    expect(dayLabels.map(({ day }) => day)).toEqual([100, 105, 110])
    expect(layout([[10, 20, 15]], (ticks) => ticks.map((tick) => `${tick} euros`)).left).toBe(72)
  })

  it('uses one axis for the values of all series', () => {
    const { top, bottom, valueLabels, lines } = layout([
      [10, null, 15],
      [null, null, 20],
    ])
    expect(valueLabels).toEqual([
      { label: '10 €', y: bottom },
      { label: '15 €', y: (top + bottom) / 2 },
      { label: '20 €', y: top },
    ])
    expect(lines.map(({ points }) => points.map((point) => point?.y))).toEqual([
      [bottom, undefined, (top + bottom) / 2],
      [undefined, undefined, top],
    ])
  })
})

describe('valueTicks', () => {
  it.each([
    ['a price that never changed', 1000, 1000, [800, 1000, 1200]],
    ['a change of two percent', 980, 1000, [600, 800, 1000, 1200]],
    ['a doubled price', 1000, 2000, [1000, 1500, 2000]],
    ['a price that started near zero', 20, 900, [0, 500, 1000]],
    ['a cent card', 2, 3, [1, 2, 3, 4]],
    ['a free card', 0, 0, [0, 1, 2]],
    ['the first two cards of a collection', 0, 2, [0, 1, 2, 3]],
  ])('fits %s', (_label, lowest, highest, expected) => {
    expect(valueTicks(lowest, highest)).toEqual(expected)
  })

  it('always contains all prices with few whole-cent ticks', () => {
    for (let highest = 1; highest < 5_000_000; highest = Math.ceil(highest * 1.37)) {
      for (const share of [0, 0.1, 0.3, 0.7, 0.95, 1]) {
        const lowest = Math.round(highest * share)
        const ticks = valueTicks(lowest, highest)
        expect(ticks[0]).toBeLessThanOrEqual(lowest)
        expect(ticks.at(-1)).toBeGreaterThanOrEqual(highest)
        expect(ticks.length).toBeLessThanOrEqual(6)
        expect(ticks.every(Number.isInteger)).toBe(true)
      }
    }
  })
})

describe('dayTicks', () => {
  it('spreads days evenly and never repeats one', () => {
    expect(dayTicks(100, 190, 4)).toEqual([100, 130, 160, 190])
    expect(dayTicks(100, 101, 4)).toEqual([100, 101])
  })
})

describe('splitLine', () => {
  const point = (x: number) => ({ x, y: 0 })

  it('draws a gap where days were not recorded', () => {
    expect(splitLine([1, 2, 5, 6], [1, 2, 5, 6].map(point))).toEqual({
      line: 'M1.0 0.0L2.0 0.0M5.0 0.0L6.0 0.0',
      gaps: 'M2.0 0.0L5.0 0.0',
      dots: [],
    })
  })

  it('shows single days as dots', () => {
    expect(splitLine([1, 3, 4], [1, 3, 4].map(point)).dots).toEqual([point(1)])
  })

  it('draws nothing across days without a price', () => {
    expect(splitLine([1, 2, 3], [point(1), null, point(3)])).toEqual({
      line: 'M1.0 0.0M3.0 0.0',
      gaps: '',
      dots: [point(1), point(3)],
    })
  })
})
