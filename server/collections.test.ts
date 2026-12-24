import { beforeEach, describe, expect, it } from 'vitest'
import { cardSearchSchema } from '../shared/api.ts'
import {
  entrySearchSchema,
  type NewEntry,
  newEntrySchema,
  type PrintingSwitch,
  printingSwitchSchema,
  UNSORTED,
} from '../shared/collections.ts'
import { getCard, listSets, searchCards } from './cards.ts'
import {
  addEntry,
  createCollection,
  deleteCollection,
  listCollections,
  moveAll,
  moveCopies,
  removeCopies,
  renameCollection,
  searchEntries,
  switchPrinting,
  updateEntry,
} from './collections.ts'
import { openDb, replaceCards } from './db.ts'
import { listTags, setCardTags } from './tags.ts'
import { insertCards, sampleCards, scryfallCard } from './testing/cards.ts'

let db: ReturnType<typeof openDb>

beforeEach(() => {
  db = openDb(':memory:')
  insertCards(db, sampleCards())
})

const find = (q: string, options = {}) => searchCards(db, { ...cardSearchSchema.parse({ q }), ...options }).cards
const cardId = (q: string) => find(q)[0]?.id ?? ''
const add = (q: string, input: Partial<NewEntry> = {}) =>
  addEntry(db, newEntrySchema.parse({ cardId: cardId(q), ...input }))
const names = (q: string, options = {}) => find(q, options).map((card) => card.name)

describe('collections', () => {
  it('leaves cards unsorted until there is a collection', () => {
    add('bolt', { quantity: 3 })
    const box = createCollection(db, 'Zinnkiste')
    add('bolt')
    expect(listCollections(db)).toEqual([
      { id: box.id, name: 'Zinnkiste', cards: 1, prints: 1, value: expect.closeTo(0.89) },
      { id: UNSORTED, name: 'Unsorted', cards: 3, prints: 1, value: expect.closeTo(2.67) },
    ])
  })

  it('keeps the place for unsorted cards as it is', () => {
    add('bolt')
    expect(() => renameCollection(db, UNSORTED, 'Box')).toThrow('stays as it is')
    expect(() => deleteCollection(db, UNSORTED)).toThrow('stays as it is')
    expect(() => createCollection(db, 'unsorted')).toThrow('There is already')
    expect(find('bolt')[0]?.owned).toBe(1)
  })

  it('rejects a name that is already taken, also when renaming', () => {
    const binder = createCollection(db, 'Binder')
    createCollection(db, 'Box')
    expect(() => createCollection(db, 'binder')).toThrow('There is already a collection “binder”.')
    expect(() => renameCollection(db, binder.id, 'Box')).toThrow('There is already')
    renameCollection(db, binder.id, 'BINDER')
    expect(listCollections(db).map((collection) => collection.name)).toEqual(['BINDER', 'Box', 'Unsorted'])
  })

  it('deletes a collection with its entries', () => {
    const box = createCollection(db, 'Box')
    add('bolt', { collectionId: box.id })
    deleteCollection(db, box.id)
    expect(find('bolt')[0]?.owned).toBe(0)
  })
})

describe('entries', () => {
  it('adds up equal copies and keeps different ones apart', () => {
    add('bolt')
    expect(add('bolt', { quantity: 2 }).quantity).toBe(3)
    add('bolt', { finish: 'foil' })
    expect(find('bolt')[0]?.owned).toBe(4)
    expect(getCard(db, cardId('bolt'))?.entries.map(({ finish, price }) => [finish, price])).toEqual([
      ['nonfoil', 0.89],
      ['foil', 1.4],
    ])
  })

  it('merges two entries that become equal', () => {
    const plain = add('bolt', { quantity: 2 })
    const foil = add('bolt', { finish: 'foil' })
    expect(updateEntry(db, foil.id, { finish: 'nonfoil' })).toMatchObject({ id: foil.id, quantity: 3 })
    expect(() => updateEntry(db, plain.id, { quantity: 1 })).toThrow('no longer in your collection')
  })

  it('removes an entry when its quantity becomes zero', () => {
    const entry = add('bolt')
    expect(updateEntry(db, entry.id, { quantity: 0 })).toBeNull()
    expect(find('is:owned')).toEqual([])
  })

  it('takes single copies back out, but only of exactly the same kind', () => {
    const { collectionId } = add('bolt', { quantity: 2 })
    add('bolt', { finish: 'foil' })
    const takeOut = (input: Partial<NewEntry> = {}) =>
      removeCopies(db, newEntrySchema.parse({ cardId: cardId('bolt'), collectionId, ...input }))
    takeOut()
    takeOut({ language: 'de' })
    takeOut({ collectionId: createCollection(db, 'Box').id })
    expect(
      searchEntries(db, entrySearchSchema.parse({})).entries.map(({ finish, quantity }) => [finish, quantity]),
    ).toEqual(
      expect.arrayContaining([
        ['nonfoil', 1],
        ['foil', 1],
      ]),
    )
    takeOut()
    takeOut()
    expect(find('bolt')[0]?.owned).toBe(1)
  })

  it('moves copies to another printing and changes nothing when that is not possible', () => {
    const { collectionId } = add('bolt', { quantity: 3, language: 'de' })
    add('sol ring', { collectionId, language: 'de', finish: 'foil' })
    const change = (input: Partial<PrintingSwitch> = {}) =>
      switchPrinting(
        db,
        printingSwitchSchema.parse({
          cardId: cardId('bolt'),
          collectionId,
          language: 'de',
          to: { cardId: cardId('sol ring'), finish: 'foil' },
          ...input,
        }),
      )
    const list = () =>
      searchEntries(db, entrySearchSchema.parse({ sort: 'name', desc: 'false' })).entries.map(
        ({ card, finish, language, quantity }) => [card.name, finish, language, quantity],
      )
    expect(change()).toMatchObject({ cardId: cardId('sol ring'), quantity: 2 })
    expect(list()).toEqual([
      ['Lightning Bolt', 'nonfoil', 'de', 2],
      ['Sol Ring', 'foil', 'de', 2],
    ])
    expect(() => change({ language: 'fr' })).toThrow('no longer in your collection')
    expect(() => change({ to: { cardId: 'gone', finish: 'foil' } })).toThrow('Unknown card.')
    expect(change({ quantity: 5 })).toMatchObject({ quantity: 4 })
    expect(list()).toEqual([['Sol Ring', 'foil', 'de', 4]])
  })

  it('moves copies to a collection and exactly the same ones back', () => {
    const box = createCollection(db, 'Box')
    add('bolt', { collectionId: box.id, quantity: 3 })
    add('bolt', { collectionId: UNSORTED, quantity: 2 })
    add('sol ring', { collectionId: UNSORTED, quantity: 4, finish: 'foil' })
    db.exec("UPDATE entries SET added_at = '2020-01-01' WHERE finish = 'foil'")
    const list = () =>
      db
        .prepare('SELECT collection_id AS place, finish, quantity FROM entries ORDER BY collection_id, finish DESC')
        .all()
        .map((entry) => Object.values(entry))
    const before = list()
    const copy = { collectionId: UNSORTED, language: 'en', condition: 'near_mint', to: box.id } as const

    const moved = moveCopies(db, [
      { ...copy, cardId: cardId('bolt'), finish: 'nonfoil', quantity: 1 },
      { ...copy, cardId: cardId('sol ring'), finish: 'foil', quantity: 9 },
      { ...copy, cardId: cardId('sol ring'), finish: 'nonfoil', quantity: 1 },
    ])
    expect(moved.map(({ finish, quantity }) => [finish, quantity])).toEqual([
      ['nonfoil', 1],
      ['foil', 4],
    ])
    expect(list()).toEqual([
      [UNSORTED, 'nonfoil', 1],
      [box.id, 'nonfoil', 4],
      [box.id, 'foil', 4],
    ])
    expect(db.prepare("SELECT added_at FROM entries WHERE finish = 'foil'").get()).toEqual({ added_at: '2020-01-01' })

    moveCopies(
      db,
      moved.map((move) => ({ ...move, collectionId: move.to, to: move.collectionId })),
    )
    expect(list()).toEqual(before)
  })

  it('moves everything at once, or nothing when the collection is gone', () => {
    add('bolt', { quantity: 2 })
    add('sol ring')
    const cardsIn = (id: number) => listCollections(db).find((collection) => collection.id === id)?.cards
    expect(() => moveAll(db, UNSORTED, 99)).toThrow('This collection no longer exists.')
    expect(cardsIn(UNSORTED)).toBe(3)
    const box = createCollection(db, 'Box')
    expect(moveAll(db, UNSORTED, box.id)).toHaveLength(2)
    expect([cardsIn(UNSORTED), cardsIn(box.id)]).toEqual([0, 3])
    expect(moveAll(db, box.id, box.id)).toHaveLength(2)
    expect(cardsIn(box.id)).toBe(3)
  })

  it('searches inside one collection with the same syntax', () => {
    const box = createCollection(db, 'Box')
    add('bolt', { collectionId: box.id, quantity: 4 })
    add('sol ring', { collectionId: box.id })
    add('delver', { collectionId: createCollection(db, 'Binder').id })
    const search = (q: string, collection?: number) =>
      searchEntries(db, { ...entrySearchSchema.parse({ q, sort: 'name', desc: 'false' }), collection })
    expect(search('mv=1', box.id)).toMatchObject({ total: 2, cards: 5, value: expect.closeTo(4.66) })
    expect(search('c:r', box.id).entries.map((entry) => entry.card.name)).toEqual(['Lightning Bolt'])
    expect(search('').total).toBe(3)
  })

  it('sorts by number inside each set, newest set first', () => {
    const cards = [
      { set: 'old', released_at: '2020-01-01', collector_number: '1' },
      ...['100', '12b', 'A-10', '12a'].map((collector_number) => ({ set: 'new', collector_number })),
    ].map(scryfallCard)
    insertCards(db, cards)
    for (const { id } of cards) addEntry(db, newEntrySchema.parse({ cardId: id }))
    const numbers = (desc: string) =>
      searchEntries(db, entrySearchSchema.parse({ sort: 'number', desc })).entries.map(
        ({ card }) => `${card.setCode} ${card.collectorNumber}`,
      )
    expect(numbers('false')).toEqual(['new A-10', 'new 12a', 'new 12b', 'new 100', 'old 1'])
    expect(numbers('true')).toEqual(['new 100', 'new 12b', 'new 12a', 'new A-10', 'old 1'])
  })
})

describe('owned cards in the search', () => {
  beforeEach(() => {
    add('bolt s:clu', { quantity: 4 })
    add('sol ring')
  })

  it.each([
    ['is:owned', ['Lightning Bolt', 'Sol Ring']],
    ['-is:owned c:r', ['Bloodbraid Elf']],
    ['owned>=4', ['Lightning Bolt']],
    ['owned<4 mv=1', ['Delver of Secrets // Insectile Aberration', 'Sol Ring']],
    ['owned:0 c:u', ['Delver of Secrets // Insectile Aberration']],
    ['in:ohne', ['Lightning Bolt', 'Sol Ring']],
    ['in:unsorted', ['Lightning Bolt', 'Sol Ring']],
  ])('%s', (query, expected) => {
    expect(names(query)).toEqual(expected)
  })

  it('counts any printing for the card, but only the exact one for printings', () => {
    expect(find('bolt s:lea')[0]?.owned).toBe(4)
    expect(find('bolt -is:owned', { prints: true }).map((card) => card.setCode)).toEqual(['lea'])
  })

  it('counts owned printings per set', () => {
    expect(listSets(db).find((set) => set.code === 'clu')).toMatchObject({ cards: 1, owned: 1 })
    expect(listSets(db).find((set) => set.code === 'lea')).toMatchObject({ cards: 1, owned: 0 })
  })
})

describe('tags', () => {
  it('finds tagged cards and drops unused tags', () => {
    const bolt = find('bolt')[0]?.oracleId ?? ''
    expect(setCardTags(db, bolt, ['Trade', 'trade', 'Burn'])).toEqual(['Burn', 'Trade'])
    expect(names('tag:TRADE')).toEqual(['Lightning Bolt'])
    setCardTags(db, bolt, ['Burn'])
    expect(listTags(db)).toEqual([{ name: 'Burn', cards: 1 }])
  })
})

it('keeps owned cards when Scryfall drops or changes them', async () => {
  add('bolt s:clu')
  add('sol ring')
  db.exec(`CREATE TABLE cards_next AS SELECT * FROM cards WHERE name = 'Sol Ring'`)
  db.exec('UPDATE cards_next SET eur = 5')
  await replaceCards(db, 'cards_next')
  expect(names('')).toEqual(['Lightning Bolt', 'Sol Ring'])
  expect(find('is:owned sol')[0]).toMatchObject({ price: 5, owned: 1 })
})
