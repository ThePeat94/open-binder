import { describe, expect, it } from 'vitest'
import type { Format } from './api.ts'
import { checkDeck, copyLimit } from './deckRules.ts'
import examples from './examples/deckRules.json' with { type: 'json' }
import { exampleDeck } from './testing/exampleDeck.ts'

describe('checkDeck', () => {
  it.each(examples.checks)('$format: $name', ({ format, cards, problems }) => {
    expect(checkDeck(format as Format | null, exampleDeck(cards))).toEqual(problems)
  })
})

describe('copyLimit', () => {
  it.each(examples.copyLimits)('$name', ({ format, printings, limit }) => {
    expect(copyLimit(format as Format | null, exampleDeck(printings))).toBe(limit ?? Number.POSITIVE_INFINITY)
  })
})
