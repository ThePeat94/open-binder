import { describe, expect, it } from 'vitest'
import examples from '../../../examples/queries.json' with { type: 'json' }
import { findTerms, parseColors, parseFormat, parseQuery, parseRarities, parseSets, setTerms } from './query.ts'

const brief = (query: string) =>
  parseQuery(query).map(({ kind, operator, value, negated }) => `${negated ? '-' : ''}${kind}${operator}${value}`)

describe('parseQuery', () => {
  it.each(examples.queries)('reads $query', ({ query, terms, problem }) => {
    expect(brief(query)).toEqual(terms)
    expect(parseQuery(query).find((term) => term.problem)?.problem).toEqual(problem)
  })

  it('keeps positions that point into the typed text', () => {
    const query = '  bolt o:"any target"'
    const [name, text] = parseQuery(query)
    expect(query.slice(name?.start, name?.end)).toBe('bolt')
    expect(query.slice(text?.start, text?.end)).toBe('o:"any target"')
    expect(query.slice(text?.valueStart, text?.end)).toBe('"any target"')
  })
})

describe('values', () => {
  it.each(examples.colors)('reads the colors $value', ({ value, letters }) => {
    expect(parseColors(value)).toBe(letters)
  })

  it.each(examples.rarities)('reads the rarities $value', ({ value, rarities }) => {
    expect(parseRarities(value)).toEqual(rarities)
  })

  it.each(examples.sets)('reads the sets $value', ({ value, sets }) => {
    expect(parseSets(value)).toEqual(sets)
  })

  it.each(examples.formats)('reads the format $value', ({ value, format }) => {
    expect(parseFormat(value)).toBe(format)
  })
})

describe('setTerms', () => {
  it('replaces only its own field and keeps the rest as typed', () => {
    expect(setTerms('bolt c:r o:"any target" -c:g', 'color', [{ operator: '=', value: 'rg' }])).toBe(
      'bolt o:"any target" -c:g c=rg',
    )
  })

  it('removes the field and quotes values with spaces', () => {
    expect(setTerms('t:elf bolt', 'type', [])).toBe('bolt')
    expect(setTerms('', 'set', [{ value: 'Time Spiral' }])).toBe('s:"Time Spiral"')
  })

  it.each(['5"', 'the "good" box', 'back\\slash "x"', '"'])('reads %s again as it was', (value) => {
    const query = `${setTerms('', 'tag', [{ value }])} bolt`
    expect(brief(query)).toEqual([`tag:${value}`, 'name:bolt'])
  })
})

describe('findTerms', () => {
  it('ignores negated and invalid terms', () => {
    expect(findTerms('mv>=2 -mv=3 mv:x', 'mv').map((term) => term.value)).toEqual(['2'])
  })
})
