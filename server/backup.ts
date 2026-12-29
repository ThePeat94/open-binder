import { execFileSync } from 'node:child_process'
import { createReadStream, createWriteStream, existsSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import { dbPath } from './paths.ts'

/** Writes a packed copy of the database to the standard output, also while the app is using it. */
async function save(): Promise<void> {
  const copy = `${dbPath}.copy`
  rmSync(copy, { force: true })
  try {
    execFileSync(process.execPath, [join(import.meta.dirname, 'copyDb.ts'), dbPath, copy], { stdio: 'inherit' })
    await pipeline(createReadStream(copy), createGzip({ level: 1 }), process.stdout)
  } finally {
    rmSync(copy, { force: true })
  }
}

/** Replaces the database with a packed copy from the standard input. The app must not be running. */
async function restore(): Promise<void> {
  const next = `${dbPath}.next`
  let cards: number
  try {
    await pipeline(process.stdin, createGunzip(), createWriteStream(next, { mode: 0o600 }))
    cards = countCards(next)
  } catch (cause) {
    rmSync(next, { force: true })
    throw new Error('This file is damaged or not a backup. Nothing has changed.', { cause })
  }
  const previous = join(dirname(dbPath), 'previous.db')
  // An unfinished change in the journal belongs to the old database and would damage the new one.
  for (const suffix of ['', '-journal']) {
    rmSync(previous + suffix, { force: true })
    if (existsSync(dbPath + suffix)) renameSync(dbPath + suffix, previous + suffix)
  }
  renameSync(next, dbPath)
  console.log(`The collection has ${cards} cards now. The one before is kept as previous.db.`)
}

function countCards(path: string): number {
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    const { quick_check } = db.prepare('PRAGMA quick_check').get() as { quick_check: string }
    if (quick_check !== 'ok') throw new Error(quick_check)
    return (db.prepare('SELECT coalesce(sum(quantity), 0) AS n FROM entries').get() as { n: number }).n
  } finally {
    db.close()
  }
}

const commands: Record<string, () => Promise<void>> = { save, restore }
const command = commands[process.argv[2] ?? '']
if (!command) throw new Error('Usage: node server/backup.ts save > <file>, node server/backup.ts restore < <file>')
await command()
