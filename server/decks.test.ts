import { beforeEach, describe, expect, it } from 'vitest'
import { cardSearchSchema } from '../shared/api.ts'
import { newEntrySchema } from '../shared/collections.ts'
import type { AddedCopies, Section } from '../shared/decks.ts'
import { buildApp } from './app.ts'
import { getCard, searchCards } from './cards.ts'
import { addEntry } from './collections.ts'
import { openDb, replaceCards, transaction } from './db.ts'
import {
  addCopies,
  changeDeck,
  copyDeck,
  createDeck,
  deleteDeck,
  findDeck,
  getDeck,
  listDecks,
  updateDeck,
} from './decks.ts'
import { insertCards, sampleCards, scryfallCard } from './testing/cards.ts'

let db: ReturnType<typeof openDb>

beforeEach(() => {
  db = openDb(':memory:')
  insertCards(db, sampleCards())
})

const cardId = (q: string) => searchCards(db, cardSearchSchema.parse({ q })).cards[0]?.id ?? ''
const newDeck = (name = 'Burn') => createDeck(db, { name, format: 'modern' }).id
const builtDeck = (name?: string) => updateDeck(db, newDeck(name), { built: true }).id
const add = (deck: number, q: string, quantity = 1, section: Section = 'main') =>
  changeDeck(db, deck, [{ cardId: cardId(q), section, quantity }])
const contents = (deck: number) =>
  getDeck(db, deck).list.map(({ section, quantity, card }) => `${section} ${quantity} ${card.name} (${card.setCode})`)

describe('decks', () => {
  it('lists the last changed deck first, with its size, colors and commanders', () => {
    const burn = newDeck()
    newDeck('Leer')
    db.exec(`UPDATE decks SET updated_at = '2020-01-01'`)
    add(burn, 'bolt', 4)
    add(burn, 'bloodbraid', 2, 'commander')
    add(burn, 'delver', 4, 'side')
    expect(listDecks(db)).toMatchObject([
      { name: 'Burn', format: 'modern', cards: 6, colors: ['R', 'G'], commanders: ['Bloodbraid Elf'] },
      { name: 'Leer', cards: 0, colors: [], commanders: [] },
    ])
  })

  it('changes name, format and whether it is built separately', () => {
    const deck = newDeck()
    updateDeck(db, deck, { name: 'Red' })
    expect(updateDeck(db, deck, { format: null })).toMatchObject({ name: 'Red', format: null, built: false })
    expect(updateDeck(db, deck, { built: true })).toMatchObject({ name: 'Red', format: null, built: true })
  })

  it('keeps the order of the decks when one is only pinned or archived', () => {
    const [older, newer] = [newDeck('Older'), newDeck('Newer')]
    const firstDeck = () => listDecks(db)[0]?.id
    db.exec(`UPDATE decks SET updated_at = '2020-01-0' || id`)
    updateDeck(db, older, { pinned: true, archived: true })
    expect(firstDeck()).toBe(newer)
    updateDeck(db, older, { note: 'Needs more lands', labels: ['Tournament'] })
    expect(firstDeck()).toBe(older)
    expect(getDeck(db, older)).toMatchObject({
      pinned: true,
      archived: true,
      note: 'Needs more lands',
      labels: ['Tournament'],
    })
  })

  it('shows the commander, otherwise the most valuable card that is not a land, until a cover is chosen', () => {
    const deck = newDeck()
    const cover = () => getDeck(db, deck).cover?.name
    expect(cover()).toBeUndefined()
    insertCards(db, [scryfallCard({ name: 'Dual Land', type_line: 'Land', prices: { eur: '300.00' } })])
    add(deck, 'dual land')
    expect(cover()).toBe('Dual Land')
    add(deck, 'bolt')
    expect(cover()).toBe('Lightning Bolt')
    add(deck, 'bloodbraid', 1, 'commander')
    expect(cover()).toBe('Bloodbraid Elf')
    updateDeck(db, deck, { coverCardId: cardId('bolt') })
    expect(cover()).toBe('Lightning Bolt')
    expect(copyDeck(db, deck, 'Copy').coverCardId).toBe(cardId('bolt'))
  })

  it('copies a deck that then changes on its own', () => {
    const deck = builtDeck()
    add(deck, 'bolt', 4)
    const copy = copyDeck(db, deck, 'Burn 2')
    expect(copy).toMatchObject({ name: 'Burn 2', format: 'modern', built: false })
    add(copy.id, 'bolt', -4)
    expect([contents(deck), contents(copy.id)]).toEqual([['main 4 Lightning Bolt (clu)'], []])
  })

  it('deletes a deck with its cards', () => {
    const deck = newDeck()
    add(deck, 'bolt')
    deleteDeck(db, deck)
    expect(db.prepare('SELECT count(*) AS n FROM deck_cards').get()).toEqual({ n: 0 })
    expect(() => getDeck(db, deck)).toThrow('This deck no longer exists.')
  })
})

describe('changes', () => {
  it('adds up copies, moves them and changes the printing', () => {
    const deck = newDeck()
    add(deck, 'bolt', 3)
    add(deck, 'bolt')
    const [clu, lea] = [cardId('bolt s:clu'), cardId('bolt s:lea')]
    changeDeck(db, deck, [
      { cardId: clu, section: 'main', quantity: -2 },
      { cardId: clu, section: 'side', quantity: 1 },
      { cardId: lea, section: 'main', quantity: 1 },
    ])
    expect(contents(deck)).toEqual([
      'main 1 Lightning Bolt (lea)',
      'main 2 Lightning Bolt (clu)',
      'side 1 Lightning Bolt (clu)',
    ])
  })

  it('applies all changes or none', () => {
    const deck = newDeck()
    const changes = [
      { cardId: cardId('sol ring'), section: 'main' as const, quantity: 1 },
      { cardId: cardId('bolt'), section: 'main' as const, quantity: -1 },
    ]
    expect(() => changeDeck(db, deck, changes)).toThrow('The deck no longer has that many copies of “Lightning Bolt”.')
    expect(contents(deck)).toEqual([])
  })
})

describe('copies from the collection', () => {
  const copies = (...list: [q: string, quantity: number][]) =>
    list.map(([q, quantity]) => ({ cardId: cardId(q), quantity }))

  it('fills up to what the format allows, over all printings and without the maybeboard', () => {
    const deck = newDeck()
    add(deck, 'bolt s:lea', 1, 'side')
    add(deck, 'bolt', 4, 'maybe')
    const result = addCopies(db, deck, copies(['bolt s:clu', 2], ['bolt s:lea', 3], ['delver', 2]))
    expect(result).toMatchObject({ added: 5, leftOut: 2 })
    expect(contents(deck)).toEqual([
      'main 2 Delver of Secrets // Insectile Aberration (isd)',
      'main 1 Lightning Bolt (lea)',
      'main 2 Lightning Bolt (clu)',
      'side 1 Lightning Bolt (lea)',
      'maybe 4 Lightning Bolt (clu)',
    ])

    changeDeck(
      db,
      deck,
      result.changes.map((change) => ({ ...change, quantity: -change.quantity })),
    )
    expect(contents(deck)).toEqual(['side 1 Lightning Bolt (lea)', 'maybe 4 Lightning Bolt (clu)'])
  })

  it('keeps to one copy with a commander or when the card is restricted, but not for basic lands', () => {
    db.exec(
      `UPDATE cards SET type_line = 'Basic Land — Island' WHERE name = 'Delver of Secrets // Insectile Aberration'`,
    )
    const commander = createDeck(db, { name: 'Lim-Dûl', format: 'commander' }).id
    add(commander, 'lim-dul', 1, 'commander')
    expect(addCopies(db, commander, copies(['lim-dul', 1], ['sol ring', 3], ['delver', 30]))).toMatchObject({
      added: 31,
      leftOut: 3,
    })
    const vintage = createDeck(db, { name: 'Vintage', format: 'vintage' }).id
    expect(addCopies(db, vintage, copies(['sol ring', 3]))).toMatchObject({ added: 1, leftOut: 2 })
  })

  it('leaves out nothing without a format, and does not touch a deck that is full already', () => {
    const idea = createDeck(db, { name: 'Idea', format: null }).id
    expect(addCopies(db, idea, copies(['bolt', 9]))).toMatchObject({ added: 9, leftOut: 0 })
    const burn = newDeck()
    add(burn, 'bolt', 4)
    db.exec(`UPDATE decks SET updated_at = '2020-01-01'`)
    expect(addCopies(db, burn, copies(['bolt', 2]))).toEqual({ added: 0, leftOut: 2, changes: [] })
    expect(findDeck(db, burn).updatedAt).toBe('2020-01-01')
    expect(() => addCopies(db, burn, [{ cardId: 'gone', quantity: 1 }])).toThrow('Unknown card.')
  })

  it('takes thousands of cards and a pile of lands back in one request', async () => {
    const cards = Array.from({ length: 6000 }, () => scryfallCard())
    transaction(db, () => insertCards(db, cards))
    const deck = createDeck(db, { name: 'Everything', format: null }).id
    const app = buildApp({ db })
    const payload = { copies: cards.map(({ id }, index) => ({ cardId: id, quantity: index === 0 ? 1500 : 1 })) }
    const response = await app.inject({ method: 'POST', url: `/api/decks/${deck}/copies`, payload })
    expect(response.json()).toMatchObject({ added: 7499, leftOut: 0 })
    const changes = (response.json() as AddedCopies).changes.map((change) => ({
      ...change,
      quantity: -change.quantity,
    }))
    const undo = await app.inject({ method: 'POST', url: `/api/decks/${deck}/cards`, payload: { changes } })
    expect(undo.json()).toMatchObject({ cards: 0 })
  })
})

describe('owned and missing cards', () => {
  const own = (q: string, quantity: number) => addEntry(db, newEntrySchema.parse({ cardId: cardId(q), quantity }))
  const need = (deck: number, name: string) => getDeck(db, deck).needs.find((need) => need.name === name)

  it('compares main deck and sideboard with the copies of any printing', () => {
    const deck = newDeck()
    add(deck, 'bolt s:clu', 3)
    add(deck, 'bolt s:lea', 1, 'side')
    add(deck, 'delver', 4, 'maybe')
    add(deck, 'bloodbraid', 2)
    own('bolt s:lea', 1)
    own('bolt s:clu', 1)
    expect(getDeck(db, deck)).toMatchObject({
      missing: { cards: 4, withoutPrice: 0, price: expect.closeTo(2 * 0.89 + 2 * 0.35) },
      borrowed: 0,
      needs: [
        { name: 'Bloodbraid Elf', needed: 2, owned: 0, missing: 2, price: 0.35 },
        { name: 'Lightning Bolt', needed: 4, owned: 2, missing: 2, price: 0.89 },
      ],
    })
    expect(getDeck(db, deck).list[0]?.card).toMatchObject({ name: 'Bloodbraid Elf', owned: 0 })
  })

  it('names other built decks that use the same copies', () => {
    const [burn, zoo] = [newDeck(), builtDeck('Zoo')]
    own('bolt', 5)
    add(burn, 'bolt', 4)
    add(zoo, 'bolt s:lea', 3)
    add(builtDeck('Vielleicht'), 'bolt', 4, 'maybe')
    expect(need(burn, 'Lightning Bolt')).toMatchObject({
      missing: 0,
      borrowed: 2,
      otherDecks: [{ id: zoo, name: 'Zoo', quantity: 3 }],
    })
    expect(need(zoo, 'Lightning Bolt')).toMatchObject({ missing: 0, borrowed: 0, otherDecks: [] })
    expect(listDecks(db).map(({ name, borrowed }) => [name, borrowed])).toContainEqual(['Burn', 2])
  })

  it('tells for a card in which decks it is', () => {
    const [burn, zoo] = [builtDeck(), newDeck('Zoo')]
    add(burn, 'bolt s:clu', 3)
    add(burn, 'bolt s:lea', 1)
    add(burn, 'bolt', 2, 'side')
    add(zoo, 'bolt', 4, 'maybe')
    expect(getCard(db, cardId('bolt'))?.decks).toEqual([
      { id: burn, name: 'Burn', built: true, section: 'main', quantity: 4 },
      { id: burn, name: 'Burn', built: true, section: 'side', quantity: 2 },
      { id: zoo, name: 'Zoo', built: false, section: 'maybe', quantity: 4 },
    ])
  })

  it('ignores the price of printings that are not allowed in tournaments', () => {
    db.exec(`UPDATE cards SET is_extra = 1 WHERE set_code = 'clu'`)
    const deck = newDeck()
    add(deck, 'bolt s:lea', 1)
    expect(need(deck, 'Lightning Bolt')?.price).toBe(412.5)
    db.exec('UPDATE cards SET eur = NULL, eur_foil = NULL')
    expect(getDeck(db, deck).missing).toEqual({ cards: 1, withoutPrice: 1, price: 0 })
  })

  it('ignores the placeholder prices of Summer Magic', () => {
    db.exec(`UPDATE cards SET set_code = 'sum', eur = 0.02 WHERE set_code = 'clu'`)
    const deck = newDeck()
    add(deck, 'bolt s:lea', 1)
    expect(getDeck(db, deck).missing).toEqual({ cards: 1, withoutPrice: 0, price: 412.5 })
  })

  it('counts a printing without a price with the lowest price of the card', () => {
    db.exec(`UPDATE cards SET eur = NULL, eur_foil = NULL WHERE set_code = 'clu'`)
    const deck = newDeck()
    add(deck, 'bolt s:clu', 2)
    expect(getDeck(db, deck).stats).toMatchObject({ price: 825, withoutPrice: 0 })
  })

  it('does not count basic lands as missing', () => {
    db.exec(`UPDATE cards SET type_line = 'Basic Land — Mountain' WHERE name = 'Sol Ring'`)
    const deck = newDeck()
    add(deck, 'sol ring', 20)
    expect(getDeck(db, deck)).toMatchObject({ missing: { cards: 0 }, needs: [{ needed: 20, missing: 0 }] })
  })
})

it('keeps cards in decks when Scryfall drops them', async () => {
  const deck = newDeck()
  add(deck, 'bolt', 4)
  add(deck, 'delver', 1, 'maybe')
  db.exec('CREATE TABLE cards_next AS SELECT * FROM cards WHERE 0')
  await replaceCards(db, 'cards_next')
  expect(contents(deck)).toEqual([
    'main 4 Lightning Bolt (clu)',
    'maybe 1 Delver of Secrets // Insectile Aberration (isd)',
  ])
})

describe('routes', () => {
  const request = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    buildApp({ db }).inject({ method, url, payload })

  it('creates, fills, renames, copies and deletes a deck', async () => {
    const created = await request('POST', '/api/decks', { name: ' Burn ' })
    expect([created.statusCode, created.json()]).toMatchObject([201, { id: 1, name: 'Burn', format: null }])
    const changes = [{ cardId: cardId('bolt'), section: 'main', quantity: 4 }]
    expect((await request('POST', '/api/decks/1/cards', { changes })).json()).toMatchObject({ cards: 4 })
    expect((await request('PATCH', '/api/decks/1', { format: 'pauper' })).json()).toMatchObject({ format: 'pauper' })
    expect((await request('POST', '/api/decks/1/copy', { name: 'Burn 2' })).json()).toMatchObject({
      id: 2,
      name: 'Burn 2',
    })
    expect((await request('DELETE', '/api/decks/1')).statusCode).toBe(204)
    expect((await request('GET', '/api/decks')).json()).toMatchObject([{ id: 2, cards: 4 }])
  })

  it.each([
    ['POST', '/api/decks', { name: ' ' }],
    ['PATCH', '/api/decks/1', { format: 'poker' }],
    ['POST', '/api/decks/1/cards', { changes: [{ cardId: 'x', section: 'main', quantity: 0 }] }],
    ['POST', '/api/decks/1/cards', { changes: [{ cardId: 'x', section: 'hand', quantity: 1 }] }],
  ] as const)('rejects %s %s with %j', async (method, url, payload) => {
    expect((await request(method, url, payload)).statusCode).toBe(400)
  })
})

describe('rules', () => {
  it('names what is wrong with the deck in its format', () => {
    const deck = newDeck()
    add(deck, 'bolt', 60)
    add(deck, 'sol ring')
    expect(getDeck(db, deck).problems.map(({ message }) => message)).toMatchObject([
      { id: 'tooManyCopies', card: 'Lightning Bolt', copies: 60, limit: 4 },
      { id: 'notLegal', card: 'Sol Ring', format: 'modern' },
    ])
    expect(listDecks(db)[0]?.problems).toHaveLength(2)
    updateDeck(db, deck, { format: null })
    expect(getDeck(db, deck).problems).toEqual([])
  })

  it('knows that old printings are allowed in Old School', () => {
    db.exec(`UPDATE cards SET legalities = '{"oldschool":"legal"}' WHERE set_code = 'lea'`)
    const deck = createDeck(db, { name: 'Old', format: 'oldschool' }).id
    add(deck, 'bolt s:clu')
    expect(getDeck(db, deck).problems.at(-1)?.message.id).toBe('legalInOtherPrinting')
    changeDeck(db, deck, [
      { cardId: cardId('bolt s:clu'), section: 'main', quantity: -1 },
      { cardId: cardId('bolt s:lea'), section: 'main', quantity: 1 },
    ])
    expect(getDeck(db, deck).problems.map(({ kind }) => kind)).toEqual(['size'])
  })

  it('finds out whether a Pauper commander was ever printed as uncommon', () => {
    const deck = createDeck(db, { name: 'Elf', format: 'paupercommander' }).id
    add(deck, 'bloodbraid', 1, 'commander')
    expect(getDeck(db, deck).problems.map(({ kind }) => kind)).toEqual(['size'])
    db.exec(`UPDATE cards SET rarity = 'rare' WHERE name = 'Bloodbraid Elf'`)
    expect(getDeck(db, deck).problems.map(({ kind }) => kind)).toEqual(['commander', 'size'])
  })
})
