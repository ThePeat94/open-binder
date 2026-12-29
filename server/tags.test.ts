import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, expect, it } from 'vitest'
import { cardSearchSchema } from '../shared/api.ts'
import { newEntrySchema } from '../shared/collections.ts'
import { searchCards } from './cards.ts'
import { addEntry } from './collections.ts'
import { openDb } from './db.ts'
import { changeTags, deleteTag, listSharedTags, listTags, renameTag, setCardTags } from './tags.ts'
import { insertCards, sampleCards, scryfallCard } from './testing/cards.ts'

let db: DatabaseSync

beforeEach(() => {
  db = openDb(':memory:')
  insertCards(db, sampleCards())
})

const find = (q: string) => searchCards(db, cardSearchSchema.parse({ q })).cards
const names = (q: string) =>
  find(q)
    .map((card) => card.name)
    .toSorted()
const cardId = (q: string) => find(q)[0]?.id ?? ''
const tag = (name: string, ...cards: string[]) =>
  changeTags(db, [{ tag: name, isSet: true, cardIds: cards.map(cardId) }])
const tagNames = () => listTags(db).map(({ name }) => name)

it('finds tagged cards and drops unused tags', () => {
  const bolt = find('bolt')[0]?.oracleId ?? ''
  expect(setCardTags(db, bolt, ['Trade', 'trade', 'Burn'])).toEqual(['Burn', 'Trade'])
  expect(names('tag:TRADE')).toEqual(['Lightning Bolt'])
  setCardTags(db, bolt, ['Burn'])
  expect(tagNames()).toEqual(['Burn'])
})

it('counts the owned copies of any printing, and the cards that are missing', () => {
  addEntry(db, newEntrySchema.parse({ cardId: cardId('bolt s:clu'), quantity: 3 }))
  addEntry(db, newEntrySchema.parse({ cardId: cardId('bolt s:clu'), finish: 'foil' }))
  tag('Trade', 'bolt', 'sol ring', 'delver')
  expect(listTags(db)).toEqual([{ name: 'Trade', cards: 4, missing: 2 }])
})

it('tags many cards and takes back exactly what has changed', () => {
  tag('Trade', 'bolt')
  const [bolt, ring] = [cardId('bolt'), cardId('sol ring')]
  expect(listSharedTags(db, [bolt, ring])).toEqual([{ name: 'Trade', isOnAll: false }])
  const done = changeTags(db, [
    { tag: 'trade', isSet: true, cardIds: [bolt, ring, 'unknown'] },
    { tag: 'Burn', isSet: true, cardIds: [bolt] },
    { tag: 'Nothing', isSet: false, cardIds: [bolt] },
  ])
  expect(done).toEqual([
    { tag: 'trade', isSet: true, cardIds: [ring] },
    { tag: 'Burn', isSet: true, cardIds: [bolt] },
  ])
  expect(listSharedTags(db, [bolt, ring])).toEqual([
    { name: 'Burn', isOnAll: false },
    { name: 'Trade', isOnAll: true },
  ])
  changeTags(
    db,
    done.map((change) => ({ ...change, isSet: !change.isSet })),
  )
  expect(tagNames()).toEqual(['Trade'])
  expect(names('tag:trade')).toEqual(['Lightning Bolt'])
})

it('sees two printings as one card', () => {
  const printing = (set: string) => scryfallCard({ name: 'Counterspell', set })
  const cards = [printing('one'), printing('two')]
  insertCards(db, cards)
  const cardIds = cards.map(({ id }) => id)
  expect(changeTags(db, [{ tag: 'Blue', isSet: true, cardIds }])).toEqual([
    { tag: 'Blue', isSet: true, cardIds: cardIds.slice(0, 1) },
  ])
  expect(listSharedTags(db, cardIds)).toEqual([{ name: 'Blue', isOnAll: true }])
})

it('renames a tag, and joins it with another one of that name', () => {
  tag('trade', 'bolt', 'sol ring')
  tag('For sale', 'bolt', 'delver')
  renameTag(db, 'trade', 'Trade')
  expect(tagNames()).toEqual(['For sale', 'Trade'])
  renameTag(db, 'For sale', 'trade')
  expect(tagNames()).toEqual(['trade'])
  expect(names('tag:trade')).toEqual(['Delver of Secrets // Insectile Aberration', 'Lightning Bolt', 'Sol Ring'])
  expect(() => renameTag(db, 'For sale', 'Sold')).toThrow('This tag no longer exists')
})

it('deletes a tag and leaves the cards with their other tags', () => {
  tag('Trade', 'bolt')
  tag('Burn', 'bolt')
  deleteTag(db, 'TRADE')
  expect(tagNames()).toEqual(['Burn'])
  expect(names('tag:burn')).toEqual(['Lightning Bolt'])
  expect(() => deleteTag(db, 'Trade')).toThrow('This tag no longer exists')
})
