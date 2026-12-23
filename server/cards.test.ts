import { beforeEach, describe, expect, it } from 'vitest'
import { type CardSearch, cardSearchSchema } from '../shared/api.ts'
import { getCard, listSets, searchCards } from './cards.ts'
import { openDb } from './db.ts'
import { insertCards, sampleCards } from './testing/cards.ts'

let db: ReturnType<typeof openDb>

beforeEach(() => {
  db = openDb(':memory:')
  insertCards(db, sampleCards())
})

const search = (q: string, options: Partial<CardSearch> = {}) =>
  searchCards(db, { ...cardSearchSchema.parse({ q }), ...options })
const names = (q: string, options?: Partial<CardSearch>) =>
  search(q, options).cards.map((card) => card.name.split(' // ')[0])

describe('searchCards', () => {
  it.each([
    ['', ['Bloodbraid Elf', 'Delver of Secrets', 'Lightning Bolt', 'Lim-Dûl the Necromancer', 'Sol Ring']],
    ['lim dul', ['Lim-Dûl the Necromancer']],
    ['LIM-DÛL', ['Lim-Dûl the Necromancer']],
    ['bolt light', ['Lightning Bolt']],
    ['t:"wizard creature"', ['Delver of Secrets', 'Lim-Dûl the Necromancer']],
    ['o:"any target"', ['Lightning Bolt']],
    ['c:r', ['Bloodbraid Elf', 'Lightning Bolt']],
    ['c=r', ['Lightning Bolt']],
    ['c:u', ['Delver of Secrets']],
    ['c:c', ['Sol Ring']],
    ['id:gruul', ['Bloodbraid Elf', 'Lightning Bolt', 'Sol Ring']],
    ['mv>=4', ['Bloodbraid Elf', 'Lim-Dûl the Necromancer']],
    ['mv>1 mv<7', ['Bloodbraid Elf']],
    ['r:mythic', ['Lim-Dûl the Necromancer']],
    ['s:isd', ['Delver of Secrets']],
    ['s:bloomburrow', ['Sol Ring']],
    ['s=blc', ['Sol Ring']],
    ['s=bloomburrow', []],
    ['f:vintage', ['Sol Ring']],
    ['f:legacy', ['Delver of Secrets', 'Lightning Bolt']],
    ['-t:creature', ['Lightning Bolt', 'Sol Ring']],
    ['goblin', []],
    ['goblin include:extras', ['Goblin']],
    ['bolt c:pink', ['Lightning Bolt']],
    ['100%', []],
    ['o:%', []],
  ])('finds the right cards for %j', (query, expected) => {
    expect(names(query)).toEqual(expected)
  })

  it('shows one entry per card with the lowest price and the preferred printing', () => {
    expect(search('bolt')).toMatchObject({ total: 1, cards: [{ setCode: 'clu', price: 0.89, printings: 2 }] })
  })

  it('shows every printing on request', () => {
    expect(search('bolt', { prints: true }).cards.map((card) => card.setCode)).toEqual(['clu', 'lea'])
  })

  it('shows a printing from the searched set', () => {
    expect(search('bolt s:lea').cards[0]).toMatchObject({ setCode: 'lea', price: 412.5 })
  })

  it('ignores the placeholder prices of Summer Magic, unless only that printing is asked for', () => {
    db.exec(`UPDATE cards SET set_code = 'sum', eur = 0.02 WHERE set_code = 'clu'`)
    expect(search('bolt').cards[0]?.price).toBe(412.5)
    expect(search('bolt s:sum').cards[0]?.price).toBe(0.02)
  })

  it('sorts by price and keeps cards without a price at the end', () => {
    expect(names('', { sort: 'price', desc: true })[0]).toBe('Lim-Dûl the Necromancer')
    db.exec(`UPDATE cards SET eur = NULL, eur_foil = NULL WHERE name = 'Sol Ring'`)
    expect(names('', { sort: 'price' }).at(-1)).toBe('Sol Ring')
    expect(names('', { sort: 'price', desc: true }).at(-1)).toBe('Sol Ring')
  })

  it('sorts by collector number, not by text', () => {
    db.exec(
      `UPDATE cards SET collector_number = CASE name WHEN 'Sol Ring' THEN '9' WHEN 'Bloodbraid Elf' THEN 'A-10' ELSE '100' END`,
    )
    expect(names('', { sort: 'number' }).slice(0, 2)).toEqual(['Sol Ring', 'Bloodbraid Elf'])
  })

  it('pages through the results with a stable total', () => {
    const first = search('', { limit: 2 })
    const second = search('', { limit: 2, offset: 2 })
    expect([first.total, second.total]).toEqual([5, 5])
    expect(new Set([...first.cards, ...second.cards].map((card) => card.id)).size).toBe(4)
  })
})

describe('getCard', () => {
  it('returns both faces and all printings', () => {
    const delver = search('delver').cards[0]
    expect(getCard(db, delver?.id ?? '')).toMatchObject({
      manaCost: '{U}',
      colors: ['U'],
      power: '1',
      images: ['https://cards.scryfall.io/display/front.webp', 'https://cards.scryfall.io/display/back.webp'],
      eurFoil: 18,
    })
    const bolt = search('bolt').cards[0]
    expect(getCard(db, bolt?.id ?? '')?.printings.map((printing) => printing.setCode)).toEqual(['clu', 'lea'])
  })

  it('returns null for an unknown id', () => {
    expect(getCard(db, 'nope')).toBeNull()
  })
})

describe('listSets', () => {
  it('lists the newest set first', () => {
    expect(listSets(db)[0]).toEqual({
      code: 'blc',
      name: 'Bloomburrow Commander',
      releasedAt: '2024-08-02',
      cards: 1,
      owned: 0,
    })
  })
})
