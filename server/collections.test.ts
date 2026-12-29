import { beforeEach, describe, expect, it } from 'vitest'
import { cardSearchSchema } from '../shared/api.ts'
import {
  type Copy,
  copySchema,
  entrySearchSchema,
  type Move,
  type NewEntry,
  newEntrySchema,
  type PrintingSwitch,
  printingSwitchSchema,
  UNSORTED,
} from '../shared/collections.ts'
import { mainType } from '../shared/deckStats.ts'
import { buildApp } from './app.ts'
import { getCard, listSets, searchCards } from './cards.ts'
import {
  addEntry,
  createCollection,
  deleteCollection,
  insertEntry,
  listCollections,
  listCopies,
  moveAll,
  moveCopies,
  removeCopies,
  restoreCollection,
  restoreCopies,
  searchEntries,
  switchPrinting,
  updateCollection,
  updateEntry,
} from './collections.ts'
import { openDb, replaceCards, transaction } from './db.ts'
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
const allEntries = () =>
  db
    .prepare(
      `SELECT collection_id, card_id, finish, language, condition, quantity, added_at FROM entries
       ORDER BY collection_id, card_id, finish`,
    )
    .all()

describe('collections', () => {
  it('leaves cards unsorted until there is a collection', () => {
    add('bolt', { quantity: 3 })
    const box = createCollection(db, 'Zinnkiste')
    add('bolt')
    expect(listCollections(db)).toMatchObject([
      { id: box.id, name: 'Zinnkiste', cards: 1, prints: 1, value: expect.closeTo(0.89) },
      { id: UNSORTED, name: 'Unsorted', cards: 3, prints: 1, value: expect.closeTo(2.67) },
    ])
  })

  it('keeps the place for unsorted cards as it is', () => {
    add('bolt')
    expect(() => updateCollection(db, UNSORTED, { name: 'Box' })).toThrow('stays as it is')
    expect(() => deleteCollection(db, UNSORTED, true)).toThrow('stays as it is')
    expect(() => createCollection(db, 'unsorted')).toThrow('There is already')
    expect(find('bolt')[0]?.owned).toBe(1)
  })

  it('rejects a name that is already taken, also when renaming', () => {
    const binder = createCollection(db, 'Binder')
    createCollection(db, 'Box')
    expect(() => createCollection(db, 'binder')).toThrow('There is already a collection “binder”.')
    expect(() => updateCollection(db, binder.id, { name: 'Box' })).toThrow('There is already')
    updateCollection(db, binder.id, { name: 'BINDER' })
    expect(listCollections(db).map((collection) => collection.name)).toEqual(['BINDER', 'Box', 'Unsorted'])
  })

  it('gives every new collection the color that the fewest others have', () => {
    const [first, second] = ['Binder', 'Box'].map((name) => createCollection(db, name))
    expect([first?.color, second?.color]).toEqual(['teal', 'amber'])
    updateCollection(db, first?.id ?? 0, { color: 'blue' })
    expect(createCollection(db, 'Case').color).toBe('teal')
    expect(createCollection(db, 'Tin', 'pink').color).toBe('pink')
  })

  it('shows the most valuable card as the cover until one is chosen', () => {
    const box = createCollection(db, 'Box')
    expect(box.cover).toBeNull()
    const [cheap, valuable] = [
      add('delver', { collectionId: box.id }),
      add('bolt', { collectionId: box.id, finish: 'foil' }),
    ]
    const cover = () => listCollections(db)[0]?.cover?.cardId
    expect(valuable.price).toBeGreaterThan(cheap.price ?? 0)
    expect(cover()).toBe(valuable.cardId)
    updateCollection(db, box.id, { coverCardId: cheap.cardId, note: 'On the shelf', pinned: true })
    expect(cover()).toBe(cheap.cardId)
    expect(listCollections(db)[0]).toMatchObject({ name: 'Box', note: 'On the shelf', pinned: true })
    updateCollection(db, box.id, { coverCardId: null })
    expect(cover()).toBe(valuable.cardId)
    expect(() => updateCollection(db, box.id, { coverCardId: 'gone' })).toThrow('Unknown card')
  })

  it('deletes a collection with its cards or keeps them unsorted, and brings back both', () => {
    const cover = cardId('delver')
    const { id } = createCollection(db, 'Box', 'pink')
    updateCollection(db, id, { note: 'On the shelf', pinned: true, coverCardId: cover })
    add('bolt', { collectionId: id, quantity: 3 })
    add('sol ring', { collectionId: id })
    add('bolt', { collectionId: UNSORTED, quantity: 2 })
    db.exec("UPDATE entries SET added_at = '2020-01-0' || id")
    const state = () => ({
      collections: listCollections(db).map(({ id: _, ...collection }) => collection),
      entries: allEntries(),
    })
    const before = state()
    const remove = (keepCards: boolean) => {
      const [box] = listCollections(db)
      if (!box) throw new Error('There is no collection')
      return { collection: box, copies: deleteCollection(db, box.id, keepCards), keepCards }
    }

    const emptied = remove(false)
    expect(find('bolt')[0]?.owned).toBe(2)
    restoreCollection(db, emptied)
    expect(state()).toEqual(before)

    const kept = remove(true)
    expect(allEntries()).toMatchObject([
      { collection_id: UNSORTED, quantity: 5 },
      { collection_id: UNSORTED, quantity: 1 },
    ])
    restoreCollection(db, kept)
    expect(state()).toEqual(before)
  })

  it('leaves kept cards alone that have found another place before the collection comes back', () => {
    const box = createCollection(db, 'Box')
    add('bolt', { collectionId: box.id, quantity: 3 })
    const copies = deleteCollection(db, box.id, true)
    const binder = createCollection(db, 'Binder')
    moveAll(db, UNSORTED, binder.id)
    restoreCollection(db, { collection: box, copies, keepCards: true })
    expect(listCollections(db).map(({ name, cards }) => [name, cards])).toEqual([
      ['Binder', 3],
      ['Box', 0],
      ['Unsorted', 0],
    ])
    expect(() => restoreCollection(db, { collection: box, copies, keepCards: true })).toThrow('already a collection')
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

  it('changes only some of the copies', () => {
    const box = createCollection(db, 'Box')
    const { id } = add('bolt', { quantity: 4, collectionId: UNSORTED })
    db.exec("UPDATE entries SET added_at = '2020-01-01'")
    expect(updateEntry(db, id, { collectionId: box.id, copies: 1 })).toMatchObject({ id, quantity: 3 })
    updateEntry(db, id, { collectionId: box.id, copies: 1 })
    updateEntry(db, id, { finish: 'foil', copies: 1 })
    expect(() => updateEntry(db, id, { collectionId: 99, copies: 1 })).toThrow('no longer exists')
    const kept = { added_at: '2020-01-01', language: 'en' }
    expect(allEntries()).toMatchObject([
      { ...kept, collection_id: UNSORTED, finish: 'foil', quantity: 1 },
      { ...kept, collection_id: UNSORTED, finish: 'nonfoil', quantity: 1 },
      { ...kept, collection_id: box.id, finish: 'nonfoil', quantity: 2 },
    ])
    expect(updateEntry(db, id, { collectionId: box.id, copies: 1 })).toMatchObject({ quantity: 3 })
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
      removeCopies(db, [copySchema.parse({ cardId: cardId('bolt'), collectionId, ...input })])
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

  it('gives moved copies their own date back after they joined equal ones', () => {
    const box = createCollection(db, 'Box')
    add('bolt', { collectionId: box.id })
    db.exec("UPDATE entries SET added_at = '2020-01-01'")
    add('bolt', { collectionId: UNSORTED, quantity: 2 })
    const before = allEntries()
    const moved = moveCopies(
      db,
      listCopies(db, { collection: UNSORTED, q: '' }).map((copy) => ({ ...copy, to: box.id })),
    )
    expect(allEntries()).toMatchObject([{ collection_id: box.id, quantity: 3, added_at: '2020-01-01' }])
    moveCopies(
      db,
      moved.map((move) => ({ ...move, collectionId: move.to, to: move.collectionId })),
    )
    expect(allEntries()).toEqual(before)
  })

  it('removes everything a search finds and puts exactly this back', () => {
    const box = createCollection(db, 'Box')
    add('bolt', { collectionId: box.id, quantity: 3, finish: 'foil', language: 'de', condition: 'played' })
    add('bolt', { collectionId: UNSORTED })
    add('sol ring', { collectionId: box.id, quantity: 2 })
    db.exec("UPDATE entries SET added_at = '2020-01-0' || id")
    const before = allEntries()

    expect(listCopies(db, { collection: box.id, q: 'c:r' })).toMatchObject([{ quantity: 3, finish: 'foil' }])
    const removed = removeCopies(db, listCopies(db, { q: 'bolt' }))
    expect(allEntries()).toMatchObject([{ card_id: cardId('sol ring') }])
    restoreCopies(db, removed)
    expect(allEntries()).toEqual(before)

    deleteCollection(db, box.id, false)
    expect(() => restoreCopies(db, removed)).toThrow('This collection no longer exists.')
  })

  it('leaves alone what another device has changed in the meantime', () => {
    const { id } = add('bolt', { quantity: 2 })
    const chosen = listCopies(db, { q: '' })
    add('bolt', { quantity: 3 })
    expect(removeCopies(db, chosen)).toMatchObject([{ quantity: 2 }])
    expect(allEntries()).toMatchObject([{ quantity: 3 }])

    updateEntry(db, id, { quantity: 0 })
    expect(add('sol ring').id).toBe(id)
    expect(removeCopies(db, chosen)).toEqual([])
    expect(allEntries()).toHaveLength(1)
  })

  it('moves and removes thousands of cards in one request each, and undoes that', async () => {
    const cards = Array.from({ length: 6000 }, () => scryfallCard())
    transaction(db, () => {
      insertCards(db, cards)
      for (const { id } of cards) insertEntry(db, newEntrySchema.parse({ cardId: id }))
    })
    const box = createCollection(db, 'Box')
    const app = buildApp({ db })
    const post = async (url: string, payload: object) => {
      const response = await app.inject({ method: 'POST', url, payload })
      expect(response.statusCode).toBeLessThan(300)
      return response.body && response.json()
    }
    const copies = (await app.inject('/api/entries/copies')).json() as Copy[]
    const moved = await post('/api/entries/move', { moves: copies.map((copy) => ({ ...copy, to: box.id })) })
    expect(moved).toHaveLength(6000)
    const back = moved.map((move: Move) => ({ ...move, collectionId: move.to, to: move.collectionId }))
    expect(await post('/api/entries/move', { moves: back })).toHaveLength(6000)
    const removed = await post('/api/entries/remove', { copies })
    expect(allEntries()).toEqual([])
    await post('/api/entries/restore', { copies: removed })
    expect(allEntries()).toHaveLength(6000)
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
    const everything = search('').entries.map(({ collectionName, collectionColor }) => [
      collectionName,
      collectionColor,
    ])
    expect(everything).toEqual([
      ['Binder', 'amber'],
      ['Box', 'teal'],
      ['Box', 'teal'],
    ])
  })

  it('sorts by set and inside each set by number', () => {
    const cards = [
      { set: 'old', released_at: '2020-01-01', collector_number: '1' },
      ...['100', '12b', 'A-10', '12a'].map((collector_number) => ({ set: 'new', collector_number })),
    ].map(scryfallCard)
    insertCards(db, cards)
    for (const { id } of cards) addEntry(db, newEntrySchema.parse({ cardId: id }))
    const numbers = (desc: string) =>
      searchEntries(db, entrySearchSchema.parse({ sort: 'set', desc })).entries.map(
        ({ card }) => `${card.setCode} ${card.collectorNumber}`,
      )
    expect(numbers('true')).toEqual(['new A-10', 'new 12a', 'new 12b', 'new 100', 'old 1'])
    expect(numbers('false')).toEqual(['old 1', 'new A-10', 'new 12a', 'new 12b', 'new 100'])
  })

  it('sorts into groups like collectors do, and knows their size before every card is loaded', () => {
    const cards = [
      { name: 'Forest', type_line: 'Basic Land — Forest', colors: [], cmc: 0 },
      { name: 'Bear', type_line: 'Creature — Bear', colors: ['G'], cmc: 2, rarity: 'rare' },
      { name: 'Arbor', type_line: 'Land Creature — Forest Dryad', colors: ['G'], cmc: 0 },
      { name: 'Little', type_line: 'Creature — Human', colors: ['W'], cmc: 0.5 },
    ].map(scryfallCard)
    insertCards(db, cards)
    for (const { id } of cards) addEntry(db, newEntrySchema.parse({ cardId: id, quantity: 2 }))
    for (const q of ['bolt', 'elf', 'delver', 'sol ring', 'lim-dul']) add(q)
    const page = (sort: string, desc = false, limit = 60) =>
      searchEntries(db, entrySearchSchema.parse({ sort, desc: String(desc), limit }))
    const list = (...search: Parameters<typeof page>) =>
      page(...search).entries.map(({ card, group }) => `${group}: ${card.name.split(' //')[0]}`)

    expect(list('color')).toEqual([
      'W: Little',
      'U: Delver of Secrets',
      'B: Lim-Dûl the Necromancer',
      'R: Lightning Bolt',
      'G: Arbor',
      'G: Bear',
      'multi: Bloodbraid Elf',
      'colorless: Sol Ring',
      'land: Forest',
    ])
    expect(list('type')).toEqual([
      'creature: Bear',
      'creature: Bloodbraid Elf',
      'creature: Delver of Secrets',
      'creature: Lim-Dûl the Necromancer',
      'creature: Little',
      'instant: Lightning Bolt',
      'artifact: Sol Ring',
      'land: Arbor',
      'land: Forest',
    ])
    expect(list('rarity', true).slice(0, 3)).toEqual([
      'mythic: Lim-Dûl the Necromancer',
      'rare: Bear',
      'uncommon: Bloodbraid Elf',
    ])
    expect(list('cmc').slice(0, 4)).toEqual(['0.0: Arbor', '0.0: Forest', '0.5: Little', '1.0: Delver of Secrets'])
    expect(page('type', false, 2)).toMatchObject({
      groups: { creature: 7, instant: 1, artifact: 1, land: 4 },
      entries: [{ group: 'creature' }, { group: 'creature' }],
    })
    expect(page('name')).toMatchObject({ groups: {}, entries: Array(9).fill({ group: null }) })
  })

  it('finds the same type for a card as the deck rules', () => {
    const lines = [
      'Legendary Enchantment Creature — God',
      'Artifact Land',
      'Sorcery // Land',
      'Token Creature — Goblin',
      'Tribal Instant — Goblin',
      'Kindred Enchantment — Elf',
      'Battle — Siege // Creature — Dinosaur',
      'Legendary Planeswalker — Jace',
      'Conspiracy',
      'Card',
    ]
    const cards = lines.map((type_line) => scryfallCard({ type_line }))
    insertCards(db, cards)
    for (const { id } of cards) addEntry(db, newEntrySchema.parse({ cardId: id }))
    const { entries } = searchEntries(db, entrySearchSchema.parse({ sort: 'type' }))
    expect(entries).toHaveLength(lines.length)
    for (const { card, group } of entries)
      expect(`${card.typeLine}: ${group}`).toBe(`${card.typeLine}: ${mainType(card.typeLine)}`)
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

  it('finds collections by a part of their name or exactly', () => {
    add('elf', { collectionId: createCollection(db, 'Binder').id })
    add('delver', { collectionId: createCollection(db, 'Red binder').id })
    expect(names('in:binder')).toHaveLength(2)
    expect(names('in=binder')).toEqual(['Bloodbraid Elf'])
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

it('keeps owned cards and covers when Scryfall drops or changes them', async () => {
  add('bolt s:clu')
  add('sol ring')
  updateCollection(db, createCollection(db, 'Box').id, { coverCardId: cardId('delver') })
  db.exec(`CREATE TABLE cards_next AS SELECT * FROM cards WHERE name = 'Sol Ring'`)
  db.exec('UPDATE cards_next SET eur = 5')
  await replaceCards(db, 'cards_next')
  expect(names('').toSorted()).toEqual(['Delver of Secrets // Insectile Aberration', 'Lightning Bolt', 'Sol Ring'])
  expect(find('is:owned sol')[0]).toMatchObject({ price: 5, owned: 1 })
})
