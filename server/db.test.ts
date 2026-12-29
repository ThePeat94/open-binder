import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { UNSORTED } from '../shared/collections.ts'
import { listCollections } from './collections.ts'
import { lacksCardData, openDb } from './db.ts'
import { type CardRow, toCardRow } from './scryfall.ts'
import { scryfallCard } from './testing/cards.ts'

let directory: string

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'deck-tracker-db-'))
})
afterEach(() => rmSync(directory, { recursive: true }))

it.each([
  [['Box'], 'Unsorted'],
  [['Box', 'ohne kollektion', 'unsorted'], 'Unsorted (scans)'],
])('adds the place for unsorted cards beside %s', (names, expected) => {
  const path = join(directory, 'app.db')
  const old = openDb(path, 5)
  old.exec('DELETE FROM collections')
  for (const name of names) old.prepare('INSERT INTO collections (name) VALUES (?)').run(name)
  old.close()

  const db = openDb(path)
  const nameOf = (id: number) => db.prepare('SELECT name FROM collections WHERE id = ?').get(id)
  expect(nameOf(UNSORTED)).toEqual({ name: expected })
  expect(nameOf(1)).toEqual({ name: 'Box' })
  db.close()
})

it('gives the collections from before there were colors one each', () => {
  const path = join(directory, 'app.db')
  const old = openDb(path, 8)
  for (const name of ['Box', 'Binder']) old.prepare('INSERT INTO collections (name) VALUES (?)').run(name)
  old.close()

  const db = openDb(path)
  expect(listCollections(db).map(({ name, color }) => `${name}: ${color}`)).toEqual([
    'Binder: amber',
    'Box: teal',
    'Unsorted: gray',
  ])
  db.close()
})

it.each([
  ['asks for the card data once more when it is from before the names on the cards', [scryfallCard()], true],
  ['leaves the first download to the user', [], false],
])('%s', (_label, cards, expected) => {
  const path = join(directory, 'app.db')
  const old = openDb(path, 10)
  for (const card of cards) {
    const { flavor_name, search_flavor, ...row } = toCardRow(card) as CardRow
    const columns = Object.keys(row)
    old
      .prepare(`INSERT INTO cards (${columns.join(', ')}) VALUES (${columns.map((column) => `:${column}`).join(', ')})`)
      .run(row)
  }
  old.close()

  const db = openDb(path)
  expect(lacksCardData(db)).toBe(expected)
  db.close()
})
