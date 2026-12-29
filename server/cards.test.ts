import { beforeEach, describe, expect, it } from 'vitest'
import { type CardSearch, cardSearchSchema } from '../shared/api.ts'
import { newEntrySchema } from '../shared/collections.ts'
import { getCard, listSets, searchCards } from './cards.ts'
import { addEntry } from './collections.ts'
import { openDb } from './db.ts'
import { saveSets } from './releases.ts'
import { insertCards, sampleCards, scryfallCard } from './testing/cards.ts'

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
    ['t:instant,artifact', ['Lightning Bolt', 'Sol Ring']],
    ['t:artifact,creature t:"legendary creature"', ['Lim-Dûl the Necromancer']],
    ['-t:creature,instant', ['Sol Ring']],
    ['t:,', ['Bloodbraid Elf', 'Delver of Secrets', 'Lightning Bolt', 'Lim-Dûl the Necromancer', 'Sol Ring']],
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

  it('shows one entry per card with the preferred printing', () => {
    expect(search('bolt')).toMatchObject({ total: 1, cards: [{ setCode: 'clu', price: 0.89, printings: 2 }] })
  })

  it('shows and sorts by the price of the printing in the picture, even if another one is cheaper', () => {
    db.exec(`UPDATE cards SET eur = 700 WHERE set_code = 'clu'`)
    expect(search('bolt').cards[0]).toMatchObject({ setCode: 'clu', price: 700 })
    expect(names('', { sort: 'price', desc: true })[0]).toBe('Lightning Bolt')
    expect(names('', { sort: 'price' }).at(-1)).toBe('Lightning Bolt')
  })

  it('shows every printing on request', () => {
    expect(search('bolt', { prints: true }).cards.map((card) => card.setCode)).toEqual(['clu', 'lea'])
  })

  it('shows a printing from the searched set', () => {
    expect(search('bolt s:lea').cards[0]).toMatchObject({ setCode: 'lea', price: 412.5 })
  })

  it('finds a card by the name that is printed on it, and shows that printing', () => {
    const id = 'adventure'
    insertCards(db, [
      scryfallCard({ name: 'Farseek', released_at: '2026-01-01' }),
      scryfallCard({ id, name: 'Farseek', flavor_name: 'Newfound Adventure', released_at: '2025-06-13' }),
    ])
    expect(search('newfound').cards).toMatchObject([{ id, name: 'Farseek', flavorName: 'Newfound Adventure' }])
    expect(search('farseek').cards).toMatchObject([{ flavorName: null, printings: 2 }])
    expect(search('farseek -newfound', { prints: true }).cards).toMatchObject([{ flavorName: null }])
    expect(getCard(db, id)?.printings.map(({ flavorName }) => flavorName)).toEqual([null, 'Newfound Adventure'])
  })

  it('does not show Summer Magic, unless only that printing is asked for', () => {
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

  it('pages through the results with a stable total', () => {
    const first = search('', { limit: 2 })
    const second = search('', { limit: 2, offset: 2 })
    expect([first.total, second.total]).toEqual([5, 5])
    expect(new Set([...first.cards, ...second.cards].map((card) => card.id)).size).toBe(4)
  })
})

describe('searchCards by number', () => {
  beforeEach(() => db.exec('DELETE FROM cards'))

  const insert = (set: string, released_at: string, numbers: string[], name?: string) =>
    insertCards(
      db,
      numbers.map((collector_number) => scryfallCard({ set, released_at, collector_number, ...(name && { name }) })),
    )
  const numbers = (q: string, options?: Partial<CardSearch>) =>
    search(q, { sort: 'number', ...options }).cards.map((card) => `${card.setCode} ${card.collectorNumber}`)

  it.each([
    [['7', 'A-10', '12', '12a', '12b', 'DMR-12', '100', 'M11-120', '2X2-134', '141', '141★', 'TD0-A144']],
    [['2020-3', '2020-10', '2021-1']],
    [['bk9', 'bk140', 'bk140sb']],
  ])('counts %j in this order', (ordered) => {
    insert('tst', '2024-01-01', ordered.toReversed())
    expect(numbers('')).toEqual(ordered.map((number) => `tst ${number}`))
    expect(numbers('', { desc: true })).toEqual(ordered.toReversed().map((number) => `tst ${number}`))
  })

  it('keeps sets apart, newest first, in both directions', () => {
    insert('old', '2020-01-01', ['1', '2'])
    insert('zzz', '2024-01-01', ['1', '2'])
    insert('aaa', '2024-01-01', ['1', '2'])
    expect(numbers('')).toEqual(['aaa 1', 'aaa 2', 'zzz 1', 'zzz 2', 'old 1', 'old 2'])
    expect(numbers('', { desc: true })).toEqual(['aaa 2', 'aaa 1', 'zzz 2', 'zzz 1', 'old 2', 'old 1'])
  })

  it('keeps a set together when its cards came out on several days', () => {
    insert('sld', '2019-12-03', ['1', '3'])
    insert('sld', '2026-01-01', ['2'])
    insert('mid', '2021-09-24', ['1'])
    expect(numbers('')).toEqual(['mid 1', 'sld 1', 'sld 2', 'sld 3'])
  })

  it('shows the regular version of a card and not a special one from the same set', () => {
    insert('old', '2020-01-01', ['1'], 'Essence Channeler')
    insert('new', '2024-01-01', ['356', '12', '1012'], 'Essence Channeler')
    insert('new', '2026-01-01', ['700'], 'Essence Channeler')
    expect(numbers('')).toEqual(['new 12'])
  })

  it('shows a printing that is not only there in foil', () => {
    insert('old', '2020-01-01', ['1'], 'Llanowar Elves')
    insert('new', '2024-01-01', ['50'], 'Llanowar Elves')
    db.exec("UPDATE cards SET finishes = 'foil' WHERE set_code = 'new'")
    expect(numbers('')).toEqual(['old 1'])
  })

  it('shows a printing with a price rather than a newer one without', () => {
    insert('old', '2020-01-01', ['1'], 'Llanowar Elves')
    insert('new', '2024-01-01', ['50'], 'Llanowar Elves')
    db.exec("UPDATE cards SET eur = 0.2 WHERE set_code = 'old'")
    expect(numbers('')).toEqual(['old 1'])
  })

  it('uses the number and the set of the printing it shows', () => {
    insert('old', '2020-01-01', ['1'], 'Llanowar Elves')
    insert('new', '2024-01-01', ['50'], 'Llanowar Elves')
    insert('old', '2020-01-01', ['3'])
    insert('new', '2024-01-01', ['7'])
    expect(numbers('')).toEqual(['new 7', 'new 50', 'old 3'])
    expect(numbers('s:old')).toEqual(['old 1', 'old 3'])
    expect(numbers('', { prints: true })).toEqual(['new 7', 'new 50', 'old 1', 'old 3'])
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
      release: { code: 'blc', name: 'Bloomburrow Commander', releasedAt: '2024-08-02' },
      cards: 1,
      owned: 0,
      cover: null,
    })
  })

  it('keeps the sets of a release together, the main set first and then the largest', () => {
    db.exec('DELETE FROM cards')
    const insert = (set: string, released_at: string, cards: number) =>
      insertCards(
        db,
        Array.from({ length: cards }, () => scryfallCard({ set, set_name: set.toUpperCase(), released_at })),
      )
    insert('tfra', '2026-10-02', 2)
    insert('frc', '2026-10-02', 3)
    insert('fra', '2026-10-02', 1)
    insert('new', '2026-11-01', 1)
    insert('pfra', '2027-01-01', 1)
    saveSets(db, [
      { code: 'fra', name: 'Reality Fracture', released_at: '2026-10-02' },
      ...['frc', 'pfra', 'tfra'].map((code) => ({ code, name: code, parent_set_code: 'fra' })),
    ])
    const codes = () => listSets(db).map(({ code, release }) => `${release.code} ${code}`)
    expect(codes()).toEqual(['new new', 'fra fra', 'fra frc', 'fra tfra', 'fra pfra'])

    db.exec("DELETE FROM cards WHERE set_code = 'fra'")
    expect(codes()).toEqual(['new new', 'fra frc', 'fra tfra', 'fra pfra'])
    expect(listSets(db)[1]?.release).toEqual({ code: 'fra', name: 'Reality Fracture', releasedAt: '2026-10-02' })
  })

  it('shows the most valuable card that is owned as the cover', () => {
    insertCards(db, [
      scryfallCard({ name: 'Cheap', set: 'blc', prices: { eur: '0.10' } }),
      scryfallCard({ name: 'Valuable', set: 'blc', prices: { eur: '99.00' } }),
    ])
    for (const { id } of search('s:blc', { sort: 'price' }).cards.slice(0, 2)) {
      addEntry(db, newEntrySchema.parse({ cardId: id }))
    }
    expect(listSets(db).find(({ code }) => code === 'blc')).toMatchObject({
      cards: 3,
      owned: 2,
      cover: { name: 'Sol Ring' },
    })
  })
})
