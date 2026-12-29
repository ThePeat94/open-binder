import { expect, it } from 'vitest'
import { matColors } from './matColors.ts'

it('takes the felt from the colors of the deck', () => {
  expect(matColors([])).toEqual(['gray'])
  expect(matColors(['B'])).toEqual(['violet'])
  expect(matColors(['W', 'R'])).toEqual(['amber', 'red'])
  expect(matColors(['W', 'U', 'B', 'G'])).toEqual(['amber'])
})
