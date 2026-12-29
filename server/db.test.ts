import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { UNSORTED } from '../shared/collections.ts'
import { listCollections } from './collections.ts'
import { openDb } from './db.ts'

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
