import { describe, expect, it } from 'vitest'
import {
  clearFilters,
  listFilters,
  readColors,
  readManaValue,
  readOwnership,
  readRarities,
  readTypes,
  removeTerms,
  writeColors,
  writeManaValue,
  writeOwnership,
  writeRarities,
  writeTypes,
} from './filters.ts'

describe('colors', () => {
  it.each(['c:wu', 'c=rg', 'id:ub', 'c:c', 'id:c'])('reads %s and writes it back unchanged', (query) => {
    expect(writeColors(query, readColors(query))).toBe(query)
  })

  it('switches between color and commander identity', () => {
    expect(writeColors('bolt c:r', { ...readColors('bolt c:r'), mode: 'commander' })).toBe('bolt id:r')
  })
})

describe('mana value', () => {
  it.each([
    ['', [0, 10]],
    ['mv=3', [3, 3]],
    ['mv>2 mv<=5', [3, 5]],
    ['mv>=12', [10, 10]],
  ])('reads %j', (query, expected) => {
    expect(readManaValue(query)).toEqual(expected)
  })

  it.each([
    [[0, 10], 'elf'],
    [[2, 10], 'elf mv>=2'],
    [[0, 3], 'elf mv<=3'],
    [[4, 4], 'elf mv=4'],
    [[10, 10], 'elf mv>=10'],
  ])('writes %j', (range, expected) => {
    expect(writeManaValue('elf mv:1', range as [number, number])).toBe(expected)
  })
})

it('combines rarities in one term', () => {
  expect(writeRarities('r:c', [...readRarities('r:c'), 'mythic'])).toBe('r:common,mythic')
})

it.each(['owned', 'missing', 'all'] as const)('switches the ownership filter to %s', (ownership) => {
  expect(readOwnership(writeOwnership('elf -is:owned', ownership))).toBe(ownership)
})

describe('types', () => {
  it.each([
    ['', { main: [], more: [] }],
    ['t:Creature,instant', { main: ['creature', 'instant'], more: [] }],
    ['t:goblin t:creature', { main: ['creature'], more: ['goblin'] }],
    ['t:artifact t:creature', { main: ['artifact'], more: ['creature'] }],
    ['t:goblin,elf -t:land', { main: [], more: ['goblin,elf'] }],
  ])('reads %j', (query, expected) => {
    expect(readTypes(query)).toEqual(expected)
  })

  it('writes the types that a card can have one of as one term', () => {
    expect(writeTypes('bolt t:goblin', { main: ['creature', 'land'], more: ['Legendary Elf'] })).toBe(
      'bolt t:creature,land t:"Legendary Elf"',
    )
  })
})

it('lists everything but names as a filter and takes any of them away', () => {
  const query = 'sol c:r "ring" -bolt mv<=2 c:pink'
  const filters = listFilters(query)
  expect(filters.map(({ kind, value }) => `${kind} ${value}`)).toEqual(['color r', 'name bolt', 'mv 2'])
  expect(removeTerms(query, filters.slice(2))).toBe('sol c:r "ring" -bolt c:pink')
  expect(clearFilters(query)).toBe('sol "ring" c:pink')
})
