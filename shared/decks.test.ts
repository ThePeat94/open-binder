import { expect, it } from 'vitest'
import { mainType } from './decks.ts'
import examples from '../examples/deckStats.json' with { type: 'json' }

it.each(Object.entries(examples.mainTypes))('lists %s under %s', (typeLine, type) => {
  expect(mainType(typeLine)).toBe(type)
})
