import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setImmediate } from 'node:timers/promises'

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
  `
  CREATE TABLE collections (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
  );
  CREATE TABLE entries (
    id INTEGER PRIMARY KEY,
    collection_id INTEGER NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
    card_id TEXT NOT NULL REFERENCES cards (id),
    finish TEXT NOT NULL,
    language TEXT NOT NULL,
    condition TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
    UNIQUE (collection_id, card_id, finish, language, condition)
  );
  CREATE INDEX entries_card ON entries (card_id);
  CREATE VIEW owned_prints AS
    SELECT card_id, sum(quantity) AS quantity FROM entries GROUP BY card_id;
  CREATE VIEW owned_cards AS
    SELECT cards.oracle_id, sum(entries.quantity) AS quantity
    FROM entries JOIN cards ON cards.id = entries.card_id GROUP BY cards.oracle_id;
  CREATE TABLE tags (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
  );
  CREATE TABLE card_tags (
    oracle_id TEXT NOT NULL,
    tag_id INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
    PRIMARY KEY (oracle_id, tag_id)
  ) WITHOUT ROWID;
  CREATE INDEX card_tags_tag ON card_tags (tag_id);
  `,
  `
  CREATE TABLE price_days (day INTEGER PRIMARY KEY, source TEXT NOT NULL);
  CREATE TABLE price_history (card_id TEXT PRIMARY KEY, nonfoil BLOB, foil BLOB, etched BLOB);
  `,
  `
  CREATE TABLE decks (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    format TEXT,
    built INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))
  );
  CREATE TABLE deck_cards (
    deck_id INTEGER NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
    section TEXT NOT NULL CHECK (section IN ('commander', 'main', 'side', 'maybe')),
    card_id TEXT NOT NULL REFERENCES cards (id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (deck_id, section, card_id)
  ) WITHOUT ROWID;
  CREATE INDEX deck_cards_card ON deck_cards (card_id);
  `,
  `
  ALTER TABLE cards ADD COLUMN illustration_id TEXT;
  ALTER TABLE cards ADD COLUMN look TEXT;
  ALTER TABLE cards ADD COLUMN image_thumb TEXT;
  CREATE INDEX cards_illustration ON cards (illustration_id, look);
  CREATE TABLE artwork_hashes (
    illustration_id TEXT NOT NULL,
    look TEXT NOT NULL,
    hash BLOB NOT NULL,
    PRIMARY KEY (illustration_id, look)
  ) WITHOUT ROWID;
  `,
  `
  INSERT INTO collections (id, name)
    SELECT 0, iif(count(*) = 0, 'Ohne Kollektion', 'Ohne Kollektion (Scans)')
    FROM collections WHERE name = 'Ohne Kollektion';
  `,
  `
  UPDATE collections
    SET name = iif(EXISTS (SELECT 1 FROM collections WHERE id != 0 AND name = 'Unsorted'), 'Unsorted (scans)', 'Unsorted')
    WHERE id = 0;
  `,
  `
  DROP INDEX cards_set;
  CREATE INDEX cards_set ON cards (set_code, released_at);
  CREATE VIEW set_days AS SELECT set_code, min(released_at) AS set_day FROM cards GROUP BY set_code;
  `,
  `
  ALTER TABLE collections ADD COLUMN color TEXT NOT NULL DEFAULT 'gray';
  ALTER TABLE collections ADD COLUMN note TEXT NOT NULL DEFAULT '';
  ALTER TABLE collections ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE collections ADD COLUMN cover_card_id TEXT REFERENCES cards (id);
  UPDATE collections SET color =
    CASE (SELECT count(*) FROM collections AS other WHERE other.id != 0 AND other.id < collections.id) % 8
      WHEN 0 THEN 'teal' WHEN 1 THEN 'amber' WHEN 2 THEN 'blue' WHEN 3 THEN 'orange'
      WHEN 4 THEN 'red' WHEN 5 THEN 'green' WHEN 6 THEN 'violet' ELSE 'pink'
    END
    WHERE id != 0;
  ALTER TABLE decks ADD COLUMN note TEXT NOT NULL DEFAULT '';
  ALTER TABLE decks ADD COLUMN labels TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE decks ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE decks ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE decks ADD COLUMN cover_card_id TEXT REFERENCES cards (id);
  `,
  `
  CREATE TABLE sets (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    released_at TEXT,
    release_code TEXT NOT NULL
  );
  `,
  `
  ALTER TABLE cards ADD COLUMN flavor_name TEXT;
  ALTER TABLE cards ADD COLUMN search_flavor TEXT NOT NULL DEFAULT '';
  INSERT INTO meta SELECT 'cards_incomplete', 'yes' WHERE EXISTS (SELECT 1 FROM cards);
  `,
  `
  CREATE TABLE local_names (
    card_id TEXT NOT NULL,
    language TEXT NOT NULL,
    name TEXT,
    checked_at TEXT NOT NULL,
    PRIMARY KEY (card_id, language)
  ) WITHOUT ROWID;
  `,
]

/** Cards the user has data for. They stay even when Scryfall drops them. */
const REFERENCED_CARDS = `
  SELECT card_id FROM entries UNION SELECT card_id FROM deck_cards
  UNION SELECT cover_card_id FROM collections WHERE cover_card_id IS NOT NULL
  UNION SELECT cover_card_id FROM decks WHERE cover_card_id IS NOT NULL`

const CHUNK_SIZE = 2000

/** Works in small steps, because one statement for all cards would stop the server for several seconds. */
export async function replaceCards(db: DatabaseSync, sourceTable: string): Promise<void> {
  const { last } = db.prepare(`SELECT max(rowid) AS last FROM ${sourceTable}`).get() as { last: number | null }
  const copy = db.prepare(`INSERT OR REPLACE INTO cards SELECT * FROM ${sourceTable} WHERE rowid BETWEEN ? AND ?`)
  for (let start = 1; start <= (last ?? 0); start += CHUNK_SIZE) {
    copy.run(start, start + CHUNK_SIZE - 1)
    await setImmediate()
  }
  db.exec(`DELETE FROM cards WHERE id NOT IN (SELECT id FROM ${sourceTable}) AND id NOT IN (${REFERENCED_CARDS})`)
}

/** True for card data from before the scanner existed, also when loading it again stopped halfway. */
export function lacksIllustrations(db: DatabaseSync): boolean {
  const missing = `SELECT 1 FROM cards WHERE illustration_id IS NULL AND id NOT IN (${REFERENCED_CARDS}) LIMIT 1`
  return db.prepare(missing).get() !== undefined
}

/** True until the cards were loaded once more after an update of the app that needs more data about them. */
export const lacksCardData = (db: DatabaseSync): boolean =>
  lacksIllustrations(db) || getMeta(db, 'cards_incomplete') !== null

/** Tests choose an older version of the database to update it from there. */
export function openDb(path: string, version = MIGRATIONS.length): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys = ON')
  db.exec('PRAGMA busy_timeout = 10000')
  const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (const [index, sql] of MIGRATIONS.slice(0, version).entries()) {
    if (index < user_version) continue
    transaction(db, () => {
      db.exec(sql)
      db.exec(`PRAGMA user_version = ${index + 1}`)
    })
  }
  return db
}

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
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
