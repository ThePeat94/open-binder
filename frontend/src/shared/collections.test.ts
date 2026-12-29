import { describe, expect, it } from 'vitest'
import examples from '../../../examples/values.json' with { type: 'json' }
import {
  COLLECTION_COLORS,
  CONDITIONS,
  type CollectionColor,
  FINISHES,
  LANGUAGES,
  suggestColor,
} from './collections.ts'

// The server can choose each of these on its own, for example when it reads a file. The interface needs a name for it.
it('knows the same values as the server', () => {
  expect(FINISHES).toEqual(examples.finishes)
  expect(LANGUAGES).toEqual(examples.languages)
  expect(CONDITIONS).toEqual(examples.conditions)
  expect(COLLECTION_COLORS).toEqual(examples.collectionColors)
})

describe('suggestColor', () => {
  it.each(examples.nextColors)('suggests $next after $used', ({ used, next }) => {
    expect(suggestColor(used as CollectionColor[])).toBe(next)
  })
})
