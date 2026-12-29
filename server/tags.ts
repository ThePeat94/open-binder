import type { DatabaseSync } from 'node:sqlite'
import type { SharedTag, Tag, TagChange } from '../shared/collections.ts'
import { transaction } from './db.ts'
import { UserError } from './errors.ts'

export function listTags(db: DatabaseSync): Tag[] {
  return db
    .prepare(
      `SELECT name, coalesce(sum(quantity), 0) AS cards, count(*) - count(quantity) AS missing
       FROM tags JOIN card_tags ON tag_id = tags.id LEFT JOIN owned_cards USING (oracle_id)
       GROUP BY tags.id ORDER BY name`,
    )
    .all() as Tag[]
}

export function listCardTags(db: DatabaseSync, oracleId: string): string[] {
  const rows = db
    .prepare('SELECT name FROM tags JOIN card_tags ON tag_id = tags.id WHERE oracle_id = ? ORDER BY name')
    .all(oracleId) as { name: string }[]
  return rows.map((row) => row.name)
}

/** The tags that at least one of the cards has. */
export function listSharedTags(db: DatabaseSync, cardIds: string[]): SharedTag[] {
  const rows = db
    .prepare(
      `WITH chosen AS (
         SELECT DISTINCT oracle_id FROM cards WHERE id IN (SELECT value FROM json_each(:cardIds))
       )
       SELECT name, count(*) = (SELECT count(*) FROM chosen) AS isOnAll
       FROM chosen JOIN card_tags USING (oracle_id) JOIN tags ON tags.id = tag_id
       GROUP BY tags.id ORDER BY name`,
    )
    .all({ cardIds: JSON.stringify(cardIds) }) as { name: string; isOnAll: number }[]
  return rows.map(({ name, isOnAll }) => ({ name, isOnAll: isOnAll === 1 }))
}

/** Creates missing tags and removes tags that no card uses any more. */
export function setCardTags(db: DatabaseSync, oracleId: string, names: string[]): string[] {
  transaction(db, () => {
    db.prepare('DELETE FROM card_tags WHERE oracle_id = ?').run(oracleId)
    for (const name of names) {
      createTag(db, name)
      db.prepare('INSERT OR IGNORE INTO card_tags (oracle_id, tag_id) SELECT ?, id FROM tags WHERE name = ?').run(
        oracleId,
        name,
      )
    }
    dropUnusedTags(db)
  })
  return listCardTags(db, oracleId)
}

/** Answers with the cards that have really changed, so that exactly this can be taken back. */
export function changeTags(db: DatabaseSync, changes: TagChange[]): TagChange[] {
  const add = db.prepare(
    `INSERT OR IGNORE INTO card_tags (oracle_id, tag_id)
     SELECT oracle_id, tags.id FROM cards JOIN tags ON tags.name = :tag WHERE cards.id = :cardId`,
  )
  const remove = db.prepare(
    `DELETE FROM card_tags WHERE oracle_id = (SELECT oracle_id FROM cards WHERE id = :cardId)
     AND tag_id = (SELECT id FROM tags WHERE name = :tag)`,
  )
  return transaction(db, () => {
    const done = changes.map(({ tag, isSet, cardIds }) => {
      if (isSet) createTag(db, tag)
      const change = isSet ? add : remove
      return { tag, isSet, cardIds: cardIds.filter((cardId) => change.run({ tag, cardId }).changes > 0) }
    })
    dropUnusedTags(db)
    return done.filter(({ cardIds }) => cardIds.length > 0)
  })
}

/** The name of another tag makes both one. */
export function renameTag(db: DatabaseSync, name: string, newName: string): void {
  const id = findTag(db, name)
  if (id === undefined) throw tagNotFound()
  const other = findTag(db, newName)
  transaction(db, () => {
    if (other !== undefined && other !== id) {
      db.prepare('UPDATE OR IGNORE card_tags SET tag_id = ? WHERE tag_id = ?').run(id, other)
      db.prepare('DELETE FROM tags WHERE id = ?').run(other)
    }
    db.prepare('UPDATE tags SET name = ? WHERE id = ?').run(newName, id)
  })
}

export function deleteTag(db: DatabaseSync, name: string): void {
  if (db.prepare('DELETE FROM tags WHERE name = ?').run(name).changes === 0) throw tagNotFound()
}

const findTag = (db: DatabaseSync, name: string) =>
  (db.prepare('SELECT id FROM tags WHERE name = ?').get(name) as { id: number } | undefined)?.id

const createTag = (db: DatabaseSync, name: string) =>
  db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(name)

const dropUnusedTags = (db: DatabaseSync) => db.exec('DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM card_tags)')

const tagNotFound = () => new UserError({ id: 'tagGone' }, 404)
