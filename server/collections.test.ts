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
  removeCopies,
  renameCollection,
  searchEntries,
  switchPrinting,
  updateEntry,
} from './collections.ts'
import { openDb, replaceCards } from './db.ts'
import { listTags, setCardTags } from './tags.ts'
import { insertCards, sampleCards } from './testing/cards.ts'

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
      { id: UNSORTED, name: 'Ohne Kollektion', cards: 3, prints: 1, value: expect.closeTo(2.67) },
    ])
  })

  it('keeps the place for unsorted cards as it is', () => {
    add('bolt')
    expect(() => renameCollection(db, UNSORTED, 'Box')).toThrow('bleibt, wie er ist')
    expect(() => deleteCollection(db, UNSORTED)).toThrow('bleibt, wie er ist')
    expect(() => createCollection(db, 'ohne kollektion')).toThrow('Es gibt schon')
    expect(find('bolt')[0]?.owned).toBe(1)
  })

  it('rejects a name that is already taken, also when renaming', () => {
    const binder = createCollection(db, 'Ordner')
    createCollection(db, 'Box')
    expect(() => createCollection(db, 'ordner')).toThrow('Es gibt schon eine Kollektion „ordner“.')
    expect(() => renameCollection(db, binder.id, 'Box')).toThrow('Es gibt schon')
    renameCollection(db, binder.id, 'ORDNER')
    expect(listCollections(db).map((collection) => collection.name)).toEqual(['Box', 'ORDNER', 'Ohne Kollektion'])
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
    expect(() => updateEntry(db, plain.id, { quantity: 1 })).toThrow('nicht mehr in deiner Sammlung')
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
    expect(() => change({ language: 'fr' })).toThrow('nicht mehr in deiner Sammlung')
    expect(() => change({ to: { cardId: 'gone', finish: 'foil' } })).toThrow('Diese Karte gibt es nicht.')
    expect(change({ quantity: 5 })).toMatchObject({ quantity: 4 })
    expect(list()).toEqual([['Sol Ring', 'foil', 'de', 4]])
  })

  it('searches inside one collection with the same syntax', () => {
    const box = createCollection(db, 'Box')
    add('bolt', { collectionId: box.id, quantity: 4 })
    add('sol ring', { collectionId: box.id })
    add('delver', { collectionId: createCollection(db, 'Ordner').id })
    const search = (q: string, collection?: number) =>
      searchEntries(db, { ...entrySearchSchema.parse({ q, sort: 'name', desc: 'false' }), collection })
    expect(search('mv=1', box.id)).toMatchObject({ total: 2, cards: 5, value: expect.closeTo(4.66) })
    expect(search('c:r', box.id).entries.map((entry) => entry.card.name)).toEqual(['Lightning Bolt'])
    expect(search('').total).toBe(3)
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
