import { describe, expect, it } from 'vitest'
import { findTerms, parseColors, parseQuery, setTerms } from './query.ts'

const brief = (query: string) =>
  parseQuery(query).map(({ kind, operator, value, negated }) => `${negated ? '-' : ''}${kind}${operator}${value}`)

describe('parseQuery', () => {
  it('splits words, fields and quoted phrases', () => {
    expect(brief('bolt t:instant o:"any target" mv<=2 -c:g')).toEqual([
      'name:bolt',
      'type:instant',
      'text:any target',
      'mv<=2',
      '-color:g',
    ])
  })

  it('keeps positions that point into the typed text', () => {
    const query = '  bolt o:"any target"'
    const [name, text] = parseQuery(query)
    expect(query.slice(name?.start, name?.end)).toBe('bolt')
    expect(query.slice(text?.start, text?.end)).toBe('o:"any target"')
    expect(query.slice(text?.valueStart, text?.end)).toBe('"any target"')
  })

  it('accepts an unfinished quote while typing', () => {
    expect(brief('o:"draw a')).toEqual(['text:draw a'])
  })

  it('reads a field without a value as a name', () => {
    expect(brief('Protection: Red')).toEqual(['name:Protection:', 'name:Red'])
  })

  it.each([
    ['farbe:rot', '„farbe“ ist kein Suchfeld.'],
    ['c:pink', '„pink“ ist keine Farbe. Nutze w, u, b, r, g oder c.'],
    ['mv>x', '„x“ ist kein Manawert.'],
    ['r:selten', '„selten“ ist keine Seltenheit.'],
    ['f:extended', '„extended“ ist kein Format.'],
  ])('explains what is wrong with %s', (query, problem) => {
    expect(parseQuery(query)[0]?.problem).toBe(problem)
  })
})

describe('parseColors', () => {
  it.each([
    ['gr', 'RG'],
    ['Izzet', 'UR'],
    ['c', ''],
    ['x', null],
  ])('reads %s', (value, expected) => {
    expect(parseColors(value)).toBe(expected)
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
})

describe('findTerms', () => {
  it('ignores negated and invalid terms', () => {
    expect(findTerms('mv>=2 -mv=3 mv:x', 'mv').map((term) => term.value)).toEqual(['2'])
  })
})
