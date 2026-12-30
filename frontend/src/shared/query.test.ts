import { describe, expect, it } from 'vitest'
import examples from '../../../examples/queries.json' with { type: 'json' }
import {
  addTerms,
  findQueryProblem,
  findTerms,
  joinQueries,
  parseColors,
  parseFormat,
  parseQuery,
  parseRarities,
  parseSets,
  readTokens,
  removeTerms,
  setTerms,
  type Term,
} from './query.ts'

const briefly = ({ kind, operator, value, negated, alternatives }: Term): unknown => {
  const minus = negated ? '-' : ''
  if (kind !== 'group') return `${minus}${kind}${operator}${value}`
  return { [`${minus}group`]: alternatives.map((terms) => terms.map(briefly)) }
}
const brief = (query: string) => parseQuery(query).map(briefly)

describe('parseQuery', () => {
  it.each(examples.queries)('reads $query', ({ query, terms, problem }) => {
    expect(brief(query)).toEqual(terms)
    expect(findQueryProblem(query)).toEqual(problem)
  })

  it.each(Object.entries(examples.limits))('allows %j only %i times', (part, limit) => {
    expect(findQueryProblem(part.repeat(limit))).toBeUndefined()
    expect(findQueryProblem(part.repeat(limit + 1))).toEqual({ id: 'tooManyTerms' })
  })

  it('stays alive with a pasted text full of brackets', () => {
    expect(brief(`${'('.repeat(50_000)}a${')'.repeat(50_000)} b`)).toHaveLength(2)
  })
})

it('knows which part of the text the search bar has to color', () => {
  const query = '  bolt -o:"any target" or -(!ring)'
  const parts = readTokens(query).map(({ kind, start, valueStart, end }) => [
    kind,
    query.slice(start, valueStart),
    query.slice(valueStart, end),
  ])
  expect(parts).toEqual([
    ['name', '', 'bolt'],
    ['text', '-o:', '"any target"'],
    ['or', 'or', ''],
    ['(', '-(', ''],
    ['exact', '!', 'ring'],
    [')', ')', ''],
  ])
})

it('says that "in:" does not search in collections any more', () => {
  const sets = ['lea', 'ltr']
  expect(findQueryProblem('in:LEA in:r,m in:ltr,xyz col:Trade', sets)).toBeUndefined()
  expect(findQueryProblem('-in="Red binder"', sets)).toEqual({ id: 'collectionsAreCol', value: 'Red binder' })
  expect(findQueryProblem('in:Trade')).toBeUndefined()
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

  it('puts brackets around alternatives', () => {
    expect(setTerms('a or b', 'type', [{ value: 'creature' }])).toBe('(a or b) t:creature')
    expect(setTerms('(a or b) t:creature', 'type', [])).toBe('a or b')
    expect(setTerms('t:elf or t:goblin', 'type', [{ value: 'creature' }])).toBe('(t:elf or t:goblin) t:creature')
    expect(setTerms('t:elf -(t:goblin or b)', 'type', [])).toBe('-(t:goblin or b)')
  })

  it.each([
    ['a or', 'a t:elf'],
    ['a (b or', 'a (b) t:elf'],
    ['a (', 'a t:elf'],
    ['a or b) c', '(a or b c) t:elf'],
    ['a or o:"draw a', '(a or o:"draw a") t:elf'],
    ['-(a or (b c', '-(a or (b c)) t:elf'],
    ['o:"', 'o:"" t:elf'],
  ])('completes %j before it adds something', (query, expected) => {
    expect(addTerms(query, 'type', [{ value: 'elf' }])).toBe(expected)
  })

  it.each(['5"', 'the "good" box', 'Mine (old)', 'or', 'back\\slash "x"', '"'])('reads %s again as it was', (value) => {
    const query = `${setTerms('', 'tag', [{ value }])} bolt`
    expect(brief(query)).toEqual([`tag:${value}`, 'name:bolt'])
  })
})

it('removes a group as a whole', () => {
  const query = 'a (b or c) d'
  expect(removeTerms(query, parseQuery(query).slice(1, 2))).toBe('a d')
  expect(removeTerms('a or b', parseQuery('a or b'))).toBe('')
})

it.each([
  ['f:modern', 'a or b', 'f:modern (a or b)'],
  ['', 'a or b', 'a or b'],
  ['f:modern id:r', '', 'f:modern id:r'],
  ['f:modern', 'a) or (b', 'f:modern (a or (b))'],
])('joins %j and %j', (first, second, expected) => {
  expect(joinQueries(first, second)).toBe(expected)
})

describe('findTerms', () => {
  it('ignores negated and invalid terms, and those that are only an alternative', () => {
    expect(findTerms('mv=2 or mv=3', 'mv')).toEqual([])
    expect(findTerms('mv=2 (mv=3 or a)', 'mv')).toHaveLength(1)
    expect(findTerms('mv>=2 -mv=3 mv:x', 'mv').map((term) => term.value)).toEqual(['2'])
  })
})
