import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { openDb } from './db.ts'
import { insertCards, scryfallCard } from './testing/cards.ts'

let directory: string
let dbPath: string

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'deck-tracker-backup-'))
  dbPath = join(directory, 'cards.db')
  const db = openDb(dbPath)
  const card = scryfallCard()
  insertCards(db, [card])
  db.prepare(
    `INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
     SELECT min(id), ?, 'nonfoil', 'en', 'NM', 3 FROM collections`,
  ).run(card.id)
  db.close()
})
afterEach(() => rmSync(directory, { recursive: true }))

function backup(command: string, input?: Buffer) {
  const script = join(import.meta.dirname, 'backup.ts')
  const env = { ...process.env, DB_PATH: dbPath }
  return spawnSync(process.execPath, [script, command], { env, input, maxBuffer: 1e8 })
}

function setQuantity(quantity: number): void {
  const db = openDb(dbPath)
  db.prepare('UPDATE entries SET quantity = ?').run(quantity)
  db.close()
}

function quantityIn(path: string): unknown {
  const db = openDb(path)
  const { quantity } = db.prepare('SELECT quantity FROM entries').get() as { quantity: number }
  db.close()
  return quantity
}

it('brings back the collection as it was and keeps the one before', () => {
  const { stdout, status } = backup('save')
  expect(status).toBe(0)
  setQuantity(7)
  const restored = backup('restore', stdout)
  expect(String(restored.stdout)).toBe('The collection has 3 cards now. The one before is kept as previous.db.\n')
  expect(quantityIn(dbPath)).toBe(3)
  expect(quantityIn(join(directory, 'previous.db'))).toBe(7)
})

it('never mixes an unfinished change of the old collection into the new one', () => {
  const { stdout } = backup('save')
  writeFileSync(`${dbPath}-journal`, 'unfinished')
  expect(backup('restore', stdout).status).toBe(0)
  expect(existsSync(`${dbPath}-journal`)).toBe(false)
  expect(existsSync(join(directory, 'previous.db-journal'))).toBe(true)
})

it.each([
  ['nothing', () => Buffer.alloc(0)],
  ['half a backup', (whole: Buffer) => whole.subarray(0, whole.length / 2)],
  ['another file', () => gzipSync('no database')],
])('changes nothing when it gets %s', (_, damage) => {
  const { stdout } = backup('save')
  const { status, stderr } = backup('restore', damage(stdout))
  expect(status).not.toBe(0)
  expect(String(stderr)).toContain('Nothing has changed.')
  expect(quantityIn(dbPath)).toBe(3)
  expect(existsSync(`${dbPath}.next`)).toBe(false)
})
