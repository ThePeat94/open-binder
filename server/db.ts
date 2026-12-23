import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const MIGRATIONS = [
  `
  CREATE TABLE cards (
    id TEXT PRIMARY KEY,
    oracle_id TEXT NOT NULL,
    name TEXT NOT NULL,
    search_name TEXT NOT NULL,
    is_extra INTEGER NOT NULL,
    set_code TEXT NOT NULL,
    set_name TEXT NOT NULL,
    collector_number TEXT NOT NULL,
    released_at TEXT NOT NULL,
    rarity TEXT NOT NULL,
    mana_cost TEXT NOT NULL,
    cmc REAL NOT NULL,
    type_line TEXT NOT NULL,
    oracle_text TEXT NOT NULL,
    colors INTEGER NOT NULL,
    color_identity INTEGER NOT NULL,
    power TEXT,
    toughness TEXT,
    loyalty TEXT,
    artist TEXT,
    finishes TEXT NOT NULL,
    legalities TEXT NOT NULL,
    image_grid TEXT,
    image_front TEXT,
    image_back TEXT,
    eur REAL,
    eur_foil REAL,
    eur_etched REAL,
    scryfall_url TEXT,
    cardmarket_url TEXT,
    preference TEXT NOT NULL
  );
  CREATE INDEX cards_oracle ON cards (oracle_id);
  CREATE INDEX cards_set ON cards (set_code);
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `,
]

export function openDb(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys = ON')
  const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (const [index, sql] of MIGRATIONS.entries()) {
    if (index < user_version) continue
    transaction(db, () => {
      db.exec(sql)
      db.exec(`PRAGMA user_version = ${index + 1}`)
    })
  }
  return db
}

export function transaction(db: DatabaseSync, work: () => void): void {
  db.exec('BEGIN')
  try {
    work()
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function getMeta(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined
  return row?.value ?? null
}

export function setMeta(db: DatabaseSync, key: string, value: string): void {
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(
    key,
    value,
  )
}
