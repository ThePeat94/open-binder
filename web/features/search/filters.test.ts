import { describe, expect, it } from 'vitest'
import {
  readColors,
  readManaValue,
  readOwnership,
  readRarities,
  writeColors,
  writeManaValue,
  writeOwnership,
  writeRarities,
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
