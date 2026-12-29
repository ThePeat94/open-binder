import { describe, expect, it } from 'vitest'
import type { DeckSummary } from '../../../shared/decks.ts'
import { type DeckFilter, findDecks, sortDecks } from './findDecks.ts'

const deck = (name: string, fields: Partial<DeckSummary> = {}) =>
  ({
    name,
    format: 'modern',
    labels: [],
    commanders: [],
    colors: [],
    pinned: false,
    price: 0,
    updatedAt: '2026-01-01',
    ...fields,
  }) as unknown as DeckSummary

const decks = [
  deck('Burn', { colors: ['W', 'R'], labels: ['Tournament'], price: 80, updatedAt: '2026-02-01' }),
  deck('Zombies', { format: 'commander', colors: ['B'], commanders: ['Lim-Dûl the Necromancer'], price: 40 }),
  deck('Artifacts', { format: null, price: 120, pinned: true }),
]
const names = (list: DeckSummary[]) => list.map(({ name }) => name)
const find = (filter: Partial<DeckFilter>) =>
  names(findDecks(decks, { q: '', format: '', colors: '', label: '', ...filter }))

describe('finding decks', () => {
  it('looks for every word in the name, the labels and the commanders', () => {
    expect(find({ q: ' ' })).toHaveLength(3)
    expect(find({ q: 'burn tourn' })).toEqual(['Burn'])
    expect(find({ q: 'lim-dul' })).toEqual(['Zombies'])
    expect(find({ q: 'burn zombies' })).toEqual([])
  })

  it('filters by format, colors and label', () => {
    expect(find({ format: 'modern' })).toEqual(['Burn'])
    expect(find({ format: 'none' })).toEqual(['Artifacts'])
    expect(find({ colors: 'wr' })).toEqual(['Burn'])
    expect(find({ colors: 'rb' })).toEqual([])
    expect(find({ colors: 'c' })).toEqual(['Artifacts'])
    expect(find({ label: 'Tournament', format: 'modern' })).toEqual(['Burn'])
  })

  it('sorts pinned decks first', () => {
    expect(names(sortDecks(decks, 'changed'))).toEqual(['Artifacts', 'Burn', 'Zombies'])
    expect(names(sortDecks(decks, 'name'))).toEqual(['Artifacts', 'Burn', 'Zombies'])
    expect(names(sortDecks(decks, 'format'))).toEqual(['Artifacts', 'Zombies', 'Burn'])
    const unpinned = decks.map((each) => ({ ...each, pinned: false }))
    expect(names(sortDecks(unpinned, 'price'))).toEqual(['Artifacts', 'Burn', 'Zombies'])
    expect(names(sortDecks(unpinned, 'format'))).toEqual(['Zombies', 'Burn', 'Artifacts'])
  })
})
