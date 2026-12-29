import { expect, it } from 'vitest'
import examples from '../../../examples/deckStats.json' with { type: 'json' }
import { mainType } from './decks.ts'

it.each(Object.entries(examples.mainTypes))('lists %s under %s', (typeLine, type) => {
  expect(mainType(typeLine)).toBe(type)
})
