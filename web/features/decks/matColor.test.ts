import { expect, it } from 'vitest'
import { matColor } from './matColor.ts'

it('takes the felt from the color of the deck', () => {
  expect([matColor([]), matColor(['B']), matColor(['W', 'R'])]).toEqual(['gray', 'violet', 'teal'])
})
