import { beforeEach, describe, expect, it } from 'vitest'
import { cardSearchSchema } from '../shared/api.ts'
import { newEntrySchema } from '../shared/collections.ts'
import { deckImportSchema, newDeckSchema } from '../shared/decks.ts'
import { formatDeckText } from '../shared/deckText.ts'
import { findClosest } from './cardFinder.ts'
import { searchCards } from './cards.ts'
import { addEntry } from './collections.ts'
import { openDb } from './db.ts'
import { createDeckFromText, importDeckText } from './deckImport.ts'
import { changeDeck, getDeck, listDecks } from './decks.ts'
import { insertCards, sampleCards, scryfallCard } from './testing/cards.ts'

let db: ReturnType<typeof openDb>

beforeEach(() => {
  db = openDb(':memory:')
  insertCards(db, [
    ...sampleCards(),
    scryfallCard({ name: 'Fire // Ice', layout: 'split', set: 'apc', collector_number: '128' }),
    scryfallCard({ name: 'Hazmat Suit (Used)', set: 'ust', collector_number: '57' }),
  ])
  db.exec(`UPDATE cards SET collector_number = '141' WHERE set_code = 'clu'`)
})

const create = (text: string, input: { format?: 'oldschool' } = {}) =>
  createDeckFromText(db, newDeckSchema.parse({ name: 'Burn', text, ...input }))
const contents = (deck: number) =>
  getDeck(db, deck).list.map(({ section, quantity, card }) => `${section} ${quantity} ${card.name} (${card.setCode})`)
const shownInSearch = (q: string, deck: number) =>
  searchCards(db, cardSearchSchema.parse({ q, deck })).cards[0]?.setCode

describe('importing a deck list', () => {
  it('finds cards by printing, front name, split name and without accents', () => {
    const text = [
      '4x Lightning Bolt (CLU) 141 *F*',
      ...['2 Lightning Bolt (LEA)', '1 Delver of Secrets', '1 Fire/Ice', '1 Lim-Dul the Necromancer'],
      ...['1 Hazmat Suit (Used)', 'SB: 1 Sol Ring'],
    ].join('\n')
    const { id, added, problems } = create(text)
    expect([added, problems]).toEqual([11, []])
    expect(contents(id)).toEqual([
      'main 1 Delver of Secrets // Insectile Aberration (isd)',
      'main 1 Fire // Ice (apc)',
      'main 1 Hazmat Suit (Used) (ust)',
      'main 2 Lightning Bolt (lea)',
      'main 4 Lightning Bolt (clu)',
      'main 1 Lim-Dûl the Necromancer (tsp)',
      'side 1 Sol Ring (blc)',
    ])
  })

  it('finds a card by the name that is printed on it, unless another card is really called like that', () => {
    insertCards(db, [
      scryfallCard({ name: 'Farseek', set: 'fca', collector_number: '45', flavor_name: 'Newfound Adventure' }),
      scryfallCard({ name: 'Farseek', set: 'fca', collector_number: '46', prices: { eur: '0.10' } }),
      scryfallCard({ name: 'Copy', set: 'fca', collector_number: '47', flavor_name: 'Sol Ring' }),
    ])
    const { id, problems } = create('1 Newfound Adventure (FCA) 45\n1 Sol Ring')
    expect(problems).toEqual([])
    expect(getDeck(db, id).list.map(({ card }) => [card.name, card.flavorName])).toEqual([
      ['Farseek', 'Newfound Adventure'],
      ['Sol Ring', null],
    ])
    expect(contents(create('1 Newfound Adventure').id)).toEqual(['main 1 Farseek (fca)'])
  })

  it('reports every line it could not follow exactly', () => {
    const { id, added, problems } = create(
      [
        '4 Lightnig Bolt',
        '1 Sol Ring (C21) 263',
        '',
        '1 Lightning Strike (CLU) 141',
        '1 Qqqqqqqqqqqq',
        '0 Sol Ring',
      ].join('\n'),
    )
    const bolt = searchCards(db, cardSearchSchema.parse({ q: 'bolt' })).cards[0]?.id
    expect(problems).toEqual([
      {
        line: 1,
        text: '4 Lightnig Bolt',
        message: { id: 'unknownCard' },
        added: false,
        suggestion: { cardId: bolt, section: 'main', quantity: 4, name: 'Lightning Bolt' },
      },
      {
        line: 2,
        text: '1 Sol Ring (C21) 263',
        message: { id: 'otherPrinting', printing: 'C21 263' },
        added: true,
        suggestion: null,
      },
      {
        line: 4,
        text: '1 Lightning Strike (CLU) 141',
        message: { id: 'otherName', card: 'Lightning Bolt' },
        added: true,
        suggestion: null,
      },
      { line: 5, text: '1 Qqqqqqqqqqqq', message: { id: 'unknownCard' }, added: false, suggestion: null },
      { line: 6, text: '0 Sol Ring', message: { id: 'quantityIsZero' }, added: false, suggestion: null },
    ])
    expect(added).toBe(2)
    expect(contents(id)).toEqual(['main 1 Lightning Bolt (clu)', 'main 1 Sol Ring (blc)'])
  })

  it('prefers a printing that is allowed in the format, then the cheapest regular one with a price', () => {
    db.exec(`UPDATE cards SET legalities = '{"oldschool":"legal"}' WHERE set_code = 'lea'`)
    expect(contents(create('Lightning Bolt', { format: 'oldschool' }).id)).toEqual(['main 1 Lightning Bolt (lea)'])
    db.exec(`UPDATE cards SET legalities = '{}'`)
    expect(contents(create('Lightning Bolt').id)).toEqual(['main 1 Lightning Bolt (clu)'])
    db.exec(`UPDATE cards SET eur = NULL, eur_foil = NULL WHERE set_code = 'clu'`)
    expect(contents(create('Lightning Bolt').id)).toEqual(['main 1 Lightning Bolt (lea)'])
  })

  it('takes a regular cheap basic land, the newest one when it costs cents, no matter which one you own', () => {
    const forest = (set: string, eur: string, day: string, more = {}) =>
      scryfallCard({
        name: 'Forest',
        set,
        released_at: day,
        prices: { eur, eur_foil: null, eur_etched: null },
        ...more,
      })
    insertCards(db, [
      forest('sld', '43.20', '2026-05-01'),
      forest('sld', '0.05', '2026-05-02'),
      forest('fdn', '0.12', '2024-11-15'),
      forest('usg', '0.04', '1998-10-12'),
      forest('unh', '0.03', '2025-01-01', { full_art: true }),
      forest('sum', '0.02', '1994-06-21'),
    ])
    const { id: cardId } = db.prepare('SELECT id FROM cards WHERE eur = 43.2').get() as { id: string }
    addEntry(db, newEntrySchema.parse({ cardId, quantity: 20 }))
    const { id } = create('10 Forest')
    expect(contents(id)).toEqual(['main 10 Forest (fdn)'])
    expect(shownInSearch('forest', create('').id)).toBe('fdn')
  })

  it('takes a printing that is not only there in foil, even if the foil is newer and cheaper', () => {
    const swamp = { name: 'Swamp', full_art: true }
    insertCards(db, [
      scryfallCard({
        ...swamp,
        set: 'trk',
        released_at: '2026-11-01',
        finishes: ['foil'],
        prices: { eur_foil: '0.05' },
      }),
      scryfallCard({ ...swamp, set: 'fdn', released_at: '2024-11-15', prices: { eur: '0.80', eur_foil: '2.00' } }),
    ])
    const { id } = create('20 Swamp')
    expect(contents(id)).toEqual(['main 20 Swamp (fdn)'])
    expect(shownInSearch('swamp', create('').id)).toBe('fdn')
  })

  it('stays with the printing that the deck already has', () => {
    const { id } = create('3 Lightning Bolt (LEA)')
    importDeckText(db, id, deckImportSchema.parse({ text: '1 Lightning Bolt', replace: false }))
    expect(contents(id)).toEqual(['main 4 Lightning Bolt (lea)'])
    expect(shownInSearch('bolt', id)).toBe('lea')
    expect(shownInSearch('bolt s:clu', id)).toBe('clu')
    importDeckText(db, id, deckImportSchema.parse({ text: '2 Lightning Bolt', replace: true }))
    expect(contents(id)).toEqual(['main 2 Lightning Bolt (lea)'])
  })

  it.each([
    ['cheap', '', 'clu'],
    ['already in the deck', '1 Lightning Bolt (LEA)', 'lea'],
  ])('shows the price of the printing that the search adds when it is %s', (_reason, text, setCode) => {
    const { id } = create(text)
    const [shown] = searchCards(db, cardSearchSchema.parse({ q: 'bolt', deck: id, sort: 'price' })).cards
    changeDeck(db, id, [{ cardId: shown?.id ?? '', section: 'side', quantity: 1 }])
    const added = getDeck(db, id).list.find(({ section }) => section === 'side')
    expect(added?.card).toMatchObject({ setCode, price: shown?.price })
  })

  it('creates an empty deck without a list, but none from a list without a known card', () => {
    expect(create('')).toMatchObject({ added: 0, problems: [] })
    expect(() => create('Hello world, how are you?')).toThrow('There is no known card in this text.')
    expect(listDecks(db)).toHaveLength(1)
  })

  it('adds to a deck or replaces it, but never clears it by accident', () => {
    const { id } = create('4 Lightning Bolt')
    const run = (text: string, replace: boolean) => importDeckText(db, id, deckImportSchema.parse({ text, replace }))
    run('1 Lightning Bolt\nSideboard\n1 Sol Ring', false)
    expect(contents(id)).toEqual(['main 5 Lightning Bolt (clu)', 'side 1 Sol Ring (blc)'])
    expect(() => run('none of these', true)).toThrow('no known card')
    expect(contents(id)).toHaveLength(2)
    const { changes } = run('2 Sol Ring', true)
    expect(contents(id)).toEqual(['main 2 Sol Ring (blc)'])
    const undo = changes.map((change) => ({ ...change, quantity: -change.quantity }))
    changeDeck(db, id, undo)
    expect(contents(id)).toEqual(['main 5 Lightning Bolt (clu)', 'side 1 Sol Ring (blc)'])
  })

  it('writes a list that imports to the same deck', () => {
    const { id } = create(
      'Commander\n1 Lim-Dûl the Necromancer\n\nDeck\n3 Lightning Bolt (LEA)\n2 Lightning Bolt (CLU)\n1 Fire // Ice\nSideboard\n1 Delver of Secrets\nMaybeboard\n1 Goblin',
    )
    const { list } = getDeck(db, id)
    const copy = create(formatDeckText(list))
    expect(copy).toMatchObject({ added: 9, problems: [] })
    expect(contents(copy.id)).toEqual(contents(id))
    expect(formatDeckText(list, { printings: false })).toContain('3 Lightning Bolt\n')
  })
})

it.each([
  ['lightnig bolt', 'lightning bolt'],
  ['atraxa', 'atraxa praetors voice'],
  ['sol rnig', 'sol ring'],
  ['completely different', null],
  ['', null],
])('finds the name closest to %j', (wanted, expected) => {
  expect(findClosest(wanted, ['lightning bolt', 'atraxas fall', 'atraxa praetors voice', 'arcana', 'sol ring'])).toBe(
    expected,
  )
})
