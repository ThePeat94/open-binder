import { expect, it } from 'vitest'
import { largerZoom, limitZoom, smallerZoom } from './zoom.ts'

it('goes up and down in the same steps, also from a value set with two fingers', () => {
  expect([largerZoom(1), smallerZoom(largerZoom(1))]).toEqual([1.1, 1])
  expect([largerZoom(1.25), smallerZoom(1.25)]).toEqual([1.3, 1.2])
  expect([largerZoom(4), smallerZoom(0.5)]).toEqual([4, 0.5])
})

it('stays within its limits, also with a broken saved value', () => {
  expect([limitZoom(9), limitZoom(0.1), limitZoom(1.234), limitZoom(Number.NaN)]).toEqual([4, 0.5, 1.25, 0.5])
})
