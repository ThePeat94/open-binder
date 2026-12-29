import { describe, expect, it } from 'vitest'
import { deckStats, mainType } from './deckStats.ts'
import examples from './examples/deckStats.json' with { type: 'json' }
import { exampleDeck } from './testing/exampleDeck.ts'

describe('deckStats', () => {
  it.each(examples.decks)('$name', ({ cards, stats }) => {
    expect(deckStats(exampleDeck(cards))).toEqual(stats)
  })
})

it.each(Object.entries(examples.mainTypes))('lists %s under %s', (typeLine, type) => {
  expect(mainType(typeLine)).toBe(type)
})
