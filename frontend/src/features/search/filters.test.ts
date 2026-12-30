import { describe, expect, it } from 'vitest'
import { removeTerms } from '../../shared/query.ts'
import {
  choose,
  clearFilters,
  listFilters,
  listTerms,
  readColors,
  readFormat,
  readManaValue,
  readOwnership,
  readRarities,
  readSets,
  readTypes,
  writeColors,
  writeFormat,
  writeManaValue,
  writeOwnership,
  writeRarities,
  writeSets,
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
  expect(writeRarities('r:c', [...readRarities('r:c'), 'mythic'], false)).toBe('r:common,mythic')
  expect(writeRarities('-r:c -r:u', [...readRarities('-r:c -r:u'), 'mythic'], true)).toBe('-r:common,uncommon,mythic')
})

it.each([
  ['r:c r:u -r:m', ['r:c', 'r:u']],
  ['-r:m -r:c -r:scarce', ['-r:m', '-r:c']],
  ['r:scarce', []],
])('shows of %j only what one filter can mean', (query, expected) => {
  expect(listTerms(query, 'rarity').map(({ text }) => text)).toEqual(expected)
})

describe('sets', () => {
  const CODES = ['ltr', 'ltc', 'dom', 'ala']
  const add = (query: string, set: string, isWithout: boolean) => {
    const chosen = readSets(query)
    return writeSets(query, choose(chosen, [...chosen.map(({ value }) => value), set]), isWithout, CODES)
  }
  const turn = (query: string, isWithout: boolean) => writeSets(query, readSets(query), isWithout, CODES)

  it.each([
    ['bolt', false, 'bolt s=dom'],
    ['s=ltr bolt', false, 'bolt s=ltr,dom'],
    ['s:LTR,ltc', false, 's=ltr,ltc,dom'],
    ['s:alara', false, 's:alara,dom'],
    ['bolt', true, 'bolt -s=dom'],
    ['-s:ltr', true, '-s:ltr -s=dom'],
    ['-s:alara,ltc', true, '-s:alara -s:ltc -s=dom'],
    ['s=ltr -s:ltc', false, '-s:ltc s=ltr,dom'],
    ['s:alara s:reborn', false, 's:reborn s:alara,dom'],
  ])('adds one to %j', (query, isWithout, expected) => {
    expect(add(query, 'dom', isWithout)).toBe(expected)
  })

  it.each([
    ['s=ltr,ltc', '-s=ltr -s=ltc'],
    ['s:alara', '-s:alara'],
    ['s:"warhammer 40,000"', '-s:"warhammer 40,000"'],
  ])('turns %j around and back', (wanted, without) => {
    expect(turn(wanted, true)).toBe(without)
    expect(turn(without, false)).toBe(wanted)
  })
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
    ['-t:creature -t:instant,land -t:goblin', { main: ['creature', 'instant', 'land'], more: ['goblin'] }],
  ])('reads %j', (query, expected) => {
    expect(readTypes(query)).toEqual(expected)
  })

  it('writes the types that a card can have one of as one term', () => {
    expect(writeTypes('bolt t:goblin', { main: ['creature', 'land'], more: ['Legendary Elf'] }, false)).toBe(
      'bolt t:creature,land t:"Legendary Elf"',
    )
    expect(writeTypes('t:creature t:goblin', { main: ['creature'], more: ['goblin'] }, true)).toBe(
      '-t:creature -t:goblin',
    )
  })
})

it('leaves alone what a filter cannot show', () => {
  expect(writeColors('c!=r c<=wu', { ...readColors('c!=r c<=wu'), colors: ['G'] })).toBe('c!=r c<=wu c:g')
  expect(readManaValue('mv!=3')).toEqual([0, 10])
  expect(readManaValue('mv:even mv<pow')).toEqual([0, 10])
  expect(writeManaValue('mv!=3 mv:even mv<5', [0, 6])).toBe('mv!=3 mv:even mv<=6')
  expect(readOwnership('is:owned or bolt')).toBe('all')
  expect(readColors('c:m id:2')).toEqual({ colors: [], colorless: false, mode: 'includes' })
  expect(writeRarities('r>=r r!=c r:u', ['common'], false)).toBe('r>=r r!=c r:common')
  expect(writeOwnership('is:foil -is:owned', 'owned')).toBe('is:foil is:owned')
  expect(readFormat('f:historic f:EDH')).toBe('commander')
  expect(writeFormat('f:historic f:edh', 'modern')).toBe('f:historic f:modern')
})

it('lists alternatives as one filter, but names stay in the search field', () => {
  const list = (query: string) => listFilters(query).map(({ kind }) => kind)
  expect(list('t:elf or bolt')).toEqual(['group'])
  expect(list('(t:elf or bolt) c:r -(a b)')).toEqual(['group', 'color', 'group'])
  expect(list('bolt or (!fire ring)')).toEqual([])
  expect(list('c:pink or c:purple')).toEqual([])
  expect(clearFilters('(bolt or ring) t:elf (mv=3 or r:c)')).toBe('bolt or ring')
})

it('lists everything but names as a filter and takes any of them away', () => {
  const query = 'sol c:r "ring" -bolt mv<=2 c:pink'
  const filters = listFilters(query)
  expect(filters.map(({ kind, value }) => `${kind} ${value}`)).toEqual(['color r', 'name bolt', 'mv 2'])
  expect(removeTerms(query, filters.slice(2))).toBe('sol c:r "ring" -bolt c:pink')
  expect(clearFilters(query)).toBe('sol "ring" c:pink')
})
