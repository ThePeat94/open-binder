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

const create = (text: string, input: { name?: string; format?: 'oldschool' } = {}) =>
  createDeckFromText(db, newDeckSchema.parse({ text, ...input }))
const contents = (deck: number) =>
  getDeck(db, deck).list.map(({ section, quantity, card }) => `${section} ${quantity} ${card.name} (${card.setCode})`)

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

  it('reports every line it could not follow exactly', () => {
    const { id, added, problems } = create(
      ['4 Lightnig Bolt', '1 Sol Ring (C21) 263', '', '1 Blitzschlag (CLU) 141', '1 Qqqqqqqqqqqq', '0 Sol Ring'].join(
        '\n',
      ),
    )
    const bolt = searchCards(db, cardSearchSchema.parse({ q: 'bolt' })).cards[0]?.id
    expect(problems).toEqual([
      {
        line: 1,
        text: '4 Lightnig Bolt',
        message: 'Unbekannte Karte.',
        added: false,
        suggestion: { cardId: bolt, section: 'main', quantity: 4, name: 'Lightning Bolt' },
      },
      {
        line: 2,
        text: '1 Sol Ring (C21) 263',
        message: 'Druck C21 263 nicht gefunden, einen anderen gewählt.',
        added: true,
        suggestion: null,
      },
      {
        line: 4,
        text: '1 Blitzschlag (CLU) 141',
        message: 'Name unbekannt, nach Set und Nummer ist es „Lightning Bolt“.',
        added: true,
        suggestion: null,
      },
      { line: 5, text: '1 Qqqqqqqqqqqq', message: 'Unbekannte Karte.', added: false, suggestion: null },
      { line: 6, text: '0 Sol Ring', message: 'Die Anzahl ist 0.', added: false, suggestion: null },
    ])
    expect(added).toBe(2)
    expect(contents(id)).toEqual(['main 1 Lightning Bolt (clu)', 'main 1 Sol Ring (blc)'])
  })

  it('prefers a printing that is allowed in the format, then one you own, then one with a price', () => {
    db.exec(`UPDATE cards SET legalities = '{"oldschool":"legal"}' WHERE set_code = 'lea'`)
    expect(contents(create('Lightning Bolt', { format: 'oldschool' }).id)).toEqual(['main 1 Lightning Bolt (lea)'])
    db.exec(`UPDATE cards SET legalities = '{}'`)
    expect(contents(create('Lightning Bolt').id)).toEqual(['main 1 Lightning Bolt (clu)'])
    db.exec(`UPDATE cards SET eur = NULL, eur_foil = NULL WHERE set_code = 'clu'`)
    expect(contents(create('Lightning Bolt').id)).toEqual(['main 1 Lightning Bolt (lea)'])
    db.exec(`UPDATE cards SET eur = NULL WHERE set_code = 'lea'`)
    const lea = searchCards(db, cardSearchSchema.parse({ q: 'bolt s:lea' })).cards[0]?.id
    addEntry(db, newEntrySchema.parse({ cardId: lea }))
    expect(contents(create('Lightning Bolt').id)).toEqual(['main 1 Lightning Bolt (lea)'])
  })

  it('prefers the printing you own most of', () => {
    const own = (set: string, quantity: number) => {
      const cardId = searchCards(db, cardSearchSchema.parse({ q: `bolt s:${set}` })).cards[0]?.id
      addEntry(db, newEntrySchema.parse({ cardId, quantity }))
    }
    own('clu', 1)
    own('lea', 3)
    expect(contents(create('4 Lightning Bolt').id)).toEqual(['main 4 Lightning Bolt (lea)'])
  })

  it('names the deck after the list and creates none without a known card', () => {
    expect(create('About\nName Burn\n\nDeck\n4 Lightning Bolt').name).toBe('Burn')
    expect(create('4 Lightning Bolt', { name: 'Rot' }).name).toBe('Rot')
    expect(create('').name).toBe('Neues Deck')
    expect(() => create('Hallo Welt, wie geht es dir?')).toThrow('In diesem Text steht keine bekannte Karte.')
    expect(listDecks(db)).toHaveLength(3)
  })

  it('adds to a deck or replaces it, but never clears it by accident', () => {
    const { id } = create('4 Lightning Bolt')
    const run = (text: string, replace: boolean) => importDeckText(db, id, deckImportSchema.parse({ text, replace }))
    run('1 Lightning Bolt\nSideboard\n1 Sol Ring', false)
    expect(contents(id)).toEqual(['main 5 Lightning Bolt (clu)', 'side 1 Sol Ring (blc)'])
    expect(() => run('nichts davon', true)).toThrow('keine bekannte Karte')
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
