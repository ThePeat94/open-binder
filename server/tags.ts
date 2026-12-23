import type { DatabaseSync } from 'node:sqlite'
import type { Tag } from '../shared/collections.ts'
import { transaction } from './db.ts'

export function listTags(db: DatabaseSync): Tag[] {
  return db
    .prepare(
      'SELECT name, count(*) AS cards FROM tags JOIN card_tags ON tag_id = tags.id GROUP BY tags.id ORDER BY name',
    )
    .all() as Tag[]
}

export function listCardTags(db: DatabaseSync, oracleId: string): string[] {
  const rows = db
    .prepare('SELECT name FROM tags JOIN card_tags ON tag_id = tags.id WHERE oracle_id = ? ORDER BY name')
    .all(oracleId) as { name: string }[]
  return rows.map((row) => row.name)
}

/** Creates missing tags and removes tags that no card uses any more. */
export function setCardTags(db: DatabaseSync, oracleId: string, names: string[]): string[] {
  transaction(db, () => {
    db.prepare('DELETE FROM card_tags WHERE oracle_id = ?').run(oracleId)
    for (const name of names) {
      db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(name)
      db.prepare('INSERT OR IGNORE INTO card_tags (oracle_id, tag_id) SELECT ?, id FROM tags WHERE name = ?').run(
        oracleId,
        name,
      )
    }
    db.exec('DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM card_tags)')
  })
  return listCardTags(db, oracleId)
}
