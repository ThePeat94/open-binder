import { describe, expect, it } from 'vitest'
import type { Place } from './place.ts'
import { createPlan } from './plan.ts'

const places = [1, 2, 3, 4, 5].map((number): Place => ({ x: number * 200, y: 100, width: 100 }))
const [one, two, three] = places as [Place, Place, Place]
const numbers = (chosen: Place[]) => chosen.map(({ x }) => x / 200)

describe('the places to search', () => {
  it('take turns, the most likely ones first', () => {
    const plan = createPlan()
    const looks = [1, 2, 3].map(() => plan(places, [], []))
    expect(looks.map((look) => numbers(look.places))).toEqual([
      [1, 2],
      [3, 4],
      [5, 1],
    ])
    expect(looks.map(({ share }) => share)).toEqual([0.4, 0.4, 0.4])
  })

  it('are searched in another size once all had their turn', () => {
    const plan = createPlan()
    const widths = [1, 2, 3, 4].map(() => plan([one, two], [], []).places.map(({ width }) => width))
    expect(widths).toEqual([
      [100, 100],
      [105, 105],
      [95, 95],
      [100, 100],
    ])
  })

  it('leave out what still lies there, also when it was found with a slightly different size', () => {
    const plan = createPlan()
    expect(plan([one], [{ ...one, x: one.x + 15, width: 90 }], [])).toEqual({ places: [], share: 1 })
    expect(numbers(plan(places, [one, three], []).places)).toEqual([2, 4])
  })

  it('start where something was seen before, but the others still get their turn', () => {
    const plan = createPlan()
    const looks = [1, 2, 3, 4, 5].map(() => plan(places, [], [two, two, three]))
    expect(looks.map((look) => numbers(look.places))).toEqual([1, 2, 3, 4, 5].map((number) => [2, 3, number]))
    expect(looks.map(({ share }) => share)).toEqual(Array(5).fill(0.2))
  })

  it('are searched in another size every time where something was seen before', () => {
    const plan = createPlan()
    const widths = [1, 2, 3].map(() => plan([one], [], [two]).places[0]?.width)
    expect(widths).toEqual([100, 105, 95])
  })

  it('that only show a part of a more likely card come in every second image', () => {
    const plan = createPlan()
    const [part, otherPart] = [0.4, 0.5].map((size) => ({ ...one, y: one.y - 20, width: one.width * size }))
    const looks = [1, 2, 3].map(() => plan([one, part as Place, two, otherPart as Place], [], [three]))
    expect(looks.map((look) => look.places.at(-1))).toEqual([one, part, two])
    expect(looks.map(({ share }) => share)).toEqual([0.5, 0, 0.5])
  })
})
