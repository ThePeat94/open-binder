import type { DatabaseSync } from 'node:sqlite'
import type { z } from 'zod'
import {
  type Collection,
  type CollectionColor,
  type CollectionPatch,
  type Copy,
  type CopySearch,
  type DeletedCollection,
  type Entry,
  type EntryPage,
  type EntryPatch,
  type EntrySearch,
  type Move,
  type newEntrySchema,
  type printingSwitchSchema,
  type RemovedCopy,
  suggestColor,
  UNSORTED,
} from '../shared/collections.ts'
import { toCondition } from './conditions.ts'
import { assertCoverExists, coverReader } from './cover.ts'
import { transaction } from './db.ts'
import { entryOrder, groupOf } from './entryOrder.ts'
import { UserError } from './errors.ts'
import type { CardRow } from './scryfall.ts'
import { toSummary } from './summary.ts'

const ENTRY_PRICE = `CASE finish WHEN 'foil' THEN eur_foil WHEN 'etched' THEN eur_etched ELSE eur END`
const ENTRY_COLUMNS = `entries.id, collection_id AS collectionId, collections.name AS collectionName,
  card_id AS cardId, finish, language, condition, quantity, ${ENTRY_PRICE} AS price`
const ENTRY_TABLES = `entries JOIN collections ON collections.id = collection_id JOIN cards ON cards.id = card_id`

export function listCollections(db: DatabaseSync): Collection[] {
  const rows = db
    .prepare(
      `SELECT collections.id, collections.name, color, note, pinned, cover_card_id AS coverCardId,
              coalesce(sum(quantity), 0) AS cards, count(DISTINCT card_id) AS prints,
              coalesce(sum(quantity * ${ENTRY_PRICE}), 0) AS value, max(added_at) AS lastAddedAt
       FROM collections LEFT JOIN entries ON collection_id = collections.id LEFT JOIN cards ON cards.id = card_id
       GROUP BY collections.id ORDER BY collections.id = ${UNSORTED}, collections.name`,
    )
    .all() as (Omit<Collection, 'pinned' | 'cover'> & { pinned: number })[]
  const mostValuable = readMostValuableCards(db)
  const readCover = coverReader(db)
  return rows.map((row) => ({
    ...row,
    pinned: row.pinned === 1,
    cover: readCover(row.coverCardId ?? mostValuable.get(row.id)),
  }))
}

function readMostValuableCards(db: DatabaseSync): Map<number, string> {
  const rows = db
    .prepare(
      `SELECT collection_id AS id, card_id AS cardId FROM (
         SELECT collection_id, card_id,
                row_number() OVER (PARTITION BY collection_id ORDER BY ${ENTRY_PRICE} DESC NULLS LAST, entries.id) AS place
         FROM entries JOIN cards ON cards.id = card_id
       ) WHERE place = 1`,
    )
    .all() as { id: number; cardId: string }[]
  return new Map(rows.map(({ id, cardId }) => [id, cardId]))
}

export function createCollection(db: DatabaseSync, name: string, color = unusedColor(db)): Collection {
  assertNameIsFree(db, name)
  const { lastInsertRowid } = db.prepare('INSERT INTO collections (name, color) VALUES (?, ?)').run(name, color)
  return listCollections(db).find(({ id }) => id === Number(lastInsertRowid)) as Collection
}

function unusedColor(db: DatabaseSync): CollectionColor {
  const rows = db.prepare('SELECT color FROM collections').all() as { color: CollectionColor }[]
  return suggestColor(rows.map(({ color }) => color))
}

export function updateCollection(db: DatabaseSync, id: number, patch: CollectionPatch): void {
  assertIsOwn(id)
  if (patch.name) assertNameIsFree(db, patch.name, id)
  assertCoverExists(db, patch.coverCardId)
  const current = listCollections(db).find((collection) => collection.id === id)
  if (!current) throw collectionNotFound()
  const { name, color, note, pinned, coverCardId } = { ...current, ...patch }
  db.prepare('UPDATE collections SET name = ?, color = ?, note = ?, pinned = ?, cover_card_id = ? WHERE id = ?').run(
    name,
    color,
    note,
    Number(pinned),
    coverCardId,
    id,
  )
}

/** The cards become unsorted or go too. Answers what was in the collection, so that it can come back. */
export function deleteCollection(db: DatabaseSync, id: number, keepCards: boolean): RemovedCopy[] {
  assertIsOwn(id)
  return transaction(db, () => {
    const copies = db
      .prepare(
        `SELECT collection_id AS collectionId, card_id AS cardId, finish, language, condition, quantity,
                added_at AS addedAt
         FROM entries WHERE collection_id = ? ORDER BY id`,
      )
      .all(id) as RemovedCopy[]
    if (keepCards) for (const copy of copies) putCopies(db, { ...copy, collectionId: UNSORTED })
    const { changes } = db.prepare('DELETE FROM collections WHERE id = ?').run(id)
    if (changes === 0) throw collectionNotFound()
    return copies
  })
}

/** Under its old ID, unless a new one has it by now. Kept cards that are no longer unsorted stay where they are now. */
export function restoreCollection(db: DatabaseSync, { collection, copies, keepCards }: DeletedCollection): void {
  transaction(db, () => {
    const { id, name, color, note, pinned, coverCardId } = collection
    assertNameIsFree(db, name)
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO collections (id, name, color, note, pinned, cover_card_id)
         VALUES ((SELECT :id WHERE :id NOT IN (SELECT id FROM collections)), :name, :color, :note, :pinned, :coverCardId)`,
      )
      .run({ id, name, color, note, pinned: Number(pinned), coverCardId })
    for (const copy of copies) {
      const taken = keepCards ? takeCopies(db, { ...copy, collectionId: UNSORTED }) : copy
      if (taken) putCopies(db, { ...copy, quantity: taken.quantity, collectionId: Number(lastInsertRowid) })
    }
  })
}

function assertExists(db: DatabaseSync, id: number): void {
  if (!db.prepare('SELECT 1 FROM collections WHERE id = ?').get(id)) throw collectionNotFound()
}

function assertIsOwn(id: number): void {
  if (id === UNSORTED) throw new UserError({ id: 'unsortedIsFixed' }, 409)
}

function assertNameIsFree(db: DatabaseSync, name: string, ownId = -1): void {
  if (db.prepare('SELECT 1 FROM collections WHERE name = ? AND id != ?').get(name, ownId)) {
    throw new UserError({ id: 'collectionExists', name }, 409)
  }
}

const collectionNotFound = () => new UserError({ id: 'collectionGone' }, 404)
const entryNotFound = () => new UserError({ id: 'entryGone' }, 404)

function entryCondition({ collection, q }: CopySearch) {
  const { sql, params } = toCondition(`include:extras ${q}`, true)
  if (collection === undefined) return { where: `WHERE ${sql}`, params }
  return { where: `WHERE ${sql} AND collection_id = ?`, params: [...params, collection] }
}

export function searchEntries(db: DatabaseSync, search: EntrySearch): EntryPage {
  const { where, params } = entryCondition(search)
  const summary = db
    .prepare(
      `SELECT count(*) AS total, coalesce(sum(quantity), 0) AS cards, coalesce(sum(quantity * ${ENTRY_PRICE}), 0) AS value
       FROM ${ENTRY_TABLES} ${where}`,
    )
    .get(...params) as { total: number; cards: number; value: number }
  const group = groupOf(search.sort)
  const groups = db
    .prepare(`SELECT ${group} AS grp, sum(quantity) AS cards FROM ${ENTRY_TABLES} ${where} GROUP BY grp`)
    .all(...params) as { grp: string | null; cards: number }[]
  const rows = db
    .prepare(
      `SELECT ${ENTRY_COLUMNS}, collections.color AS collectionColor, ${group} AS grp
       FROM ${ENTRY_TABLES} LEFT JOIN set_days USING (set_code) ${where}
       ORDER BY ${entryOrder(search.sort, search.desc)}, entries.id
       LIMIT ? OFFSET ?`,
    )
    .all(...params, search.limit, search.offset) as (Entry & { collectionColor: CollectionColor; grp: string | null })[]
  const cardById = db.prepare('SELECT * FROM cards WHERE id = ?')
  return {
    ...summary,
    sort: search.sort,
    groups: Object.fromEntries(groups.flatMap(({ grp, cards }) => (grp === null ? [] : [[grp, cards]]))),
    entries: rows.map(({ grp: group, ...entry }) => ({
      ...entry,
      group,
      card: toSummary(cardById.get(entry.cardId) as CardRow),
    })),
  }
}

/** Everything that matches a search, for changing it all at once. */
export function listCopies(db: DatabaseSync, search: CopySearch): Copy[] {
  const { where, params } = entryCondition(search)
  return db
    .prepare(
      `SELECT collection_id AS collectionId, card_id AS cardId, finish, language, condition, quantity
       FROM ${ENTRY_TABLES} ${where} ORDER BY entries.id`,
    )
    .all(...params) as Copy[]
}

export function listCardEntries(db: DatabaseSync, oracleId: string): Entry[] {
  return db
    .prepare(
      `SELECT ${ENTRY_COLUMNS} FROM ${ENTRY_TABLES} WHERE oracle_id = ?
       ORDER BY collections.name, released_at DESC, entries.id`,
    )
    .all(oracleId) as Entry[]
}

function getEntry(db: DatabaseSync, id: number): Entry {
  const entry = db.prepare(`SELECT ${ENTRY_COLUMNS} FROM ${ENTRY_TABLES} WHERE entries.id = ?`).get(id)
  if (!entry) throw entryNotFound()
  return entry as Entry
}

export function addEntry(db: DatabaseSync, input: z.output<typeof newEntrySchema>): Entry {
  return transaction(db, () => insertEntry(db, input))
}

export function insertEntry(db: DatabaseSync, input: z.output<typeof newEntrySchema>): Entry {
  if (!db.prepare('SELECT 1 FROM cards WHERE id = ?').get(input.cardId)) {
    throw new UserError({ id: 'unknownCard' }, 404)
  }
  const collectionId = input.collectionId ?? firstCollection(db)
  assertExists(db, collectionId)
  const { id } = db
    .prepare(
      `INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (collection_id, card_id, finish, language, condition)
       DO UPDATE SET quantity = quantity + excluded.quantity
       RETURNING id`,
    )
    .get(collectionId, input.cardId, input.finish, input.language, input.condition, input.quantity) as { id: number }
  return getEntry(db, id)
}

/** Takes out what is still there and answers it, so that exactly this can be put back. */
export function removeCopies(db: DatabaseSync, copies: Copy[]): RemovedCopy[] {
  return transaction(db, () =>
    copies.flatMap((copy) => {
      const taken = takeCopies(db, copy)
      return taken ? [{ ...copy, ...taken }] : []
    }),
  )
}

export function restoreCopies(db: DatabaseSync, copies: RemovedCopy[]): void {
  transaction(db, () => {
    for (const id of new Set(copies.map(({ collectionId }) => collectionId))) assertExists(db, id)
    for (const copy of copies) putCopies(db, copy)
  })
}

export function switchPrinting(db: DatabaseSync, { to, ...from }: z.output<typeof printingSwitchSchema>): Entry {
  return transaction(db, () => {
    const taken = takeCopies(db, from)
    if (!taken) throw entryNotFound()
    return insertEntry(db, { ...from, ...to, quantity: taken.quantity })
  })
}

/** Moves what is still there and answers it, so that exactly this can be moved back. */
export function moveCopies(db: DatabaseSync, moves: Move[]): Move[] {
  return transaction(db, () => {
    for (const id of new Set(moves.map(({ to }) => to))) assertExists(db, id)
    return moves.flatMap((move) => {
      const taken = takeCopies(db, move)
      if (!taken) return []
      putCopies(db, { ...move, ...taken, collectionId: move.to, addedAt: move.addedAt ?? taken.addedAt })
      return [{ ...move, ...taken }]
    })
  })
}

export const moveAll = (db: DatabaseSync, from: number, to: number): Move[] =>
  moveCopies(
    db,
    listCopies(db, { collection: from, q: '' }).map((copy) => ({ ...copy, to })),
  )

/** Copies that join equal ones get their date. */
function putCopies(db: DatabaseSync, copy: RemovedCopy): void {
  const { collectionId, cardId, finish, language, condition, quantity, addedAt } = copy
  db.prepare(
    `INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity, added_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (collection_id, card_id, finish, language, condition)
     DO UPDATE SET quantity = quantity + excluded.quantity`,
  ).run(collectionId, cardId, finish, language, condition, quantity, addedAt)
}

/** Answers how many copies there were to take, and since when. */
export function takeCopies(
  db: DatabaseSync,
  input: z.output<typeof newEntrySchema>,
): Pick<RemovedCopy, 'quantity' | 'addedAt'> | null {
  const entry = db
    .prepare(
      `SELECT id, quantity, added_at AS addedAt FROM entries
       WHERE collection_id = ? AND card_id = ? AND finish = ? AND language = ? AND condition = ?`,
    )
    .get(input.collectionId ?? null, input.cardId, input.finish, input.language, input.condition) as
    | { id: number; quantity: number; addedAt: string }
    | undefined
  if (!entry) return null
  const { id, quantity, addedAt } = entry
  if (quantity > input.quantity) {
    db.prepare('UPDATE entries SET quantity = quantity - ? WHERE id = ?').run(input.quantity, id)
    return { quantity: input.quantity, addedAt }
  }
  deleteEntry(db, id)
  return { quantity, addedAt }
}

function firstCollection(db: DatabaseSync): number {
  const first = db.prepare(`SELECT id FROM collections ORDER BY id = ${UNSORTED}, id LIMIT 1`).get()
  return (first as { id: number }).id
}

/** Merges into an existing entry when the change makes both equal. Answers the entry with the copies that are left. */
export function updateEntry(db: DatabaseSync, id: number, patch: EntryPatch): Entry | null {
  return transaction(db, () => {
    const current = getEntry(db, id)
    if (patch.quantity === 0) {
      deleteEntry(db, id)
      return null
    }
    const { copies = current.quantity, ...changes } = patch
    const next = { ...current, ...changes }
    assertExists(db, next.collectionId)
    if (copies < current.quantity) {
      const taken = takeCopies(db, { ...current, quantity: copies })
      if (taken) putCopies(db, { ...next, ...taken })
      return getEntry(db, id)
    }
    const twin = db
      .prepare(
        `SELECT id, quantity FROM entries
         WHERE collection_id = ? AND card_id = ? AND finish = ? AND language = ? AND condition = ? AND id != ?`,
      )
      .get(next.collectionId, next.cardId, next.finish, next.language, next.condition, id) as
      | { id: number; quantity: number }
      | undefined
    if (twin) deleteEntry(db, twin.id)
    db.prepare(
      'UPDATE entries SET collection_id = ?, finish = ?, language = ?, condition = ?, quantity = ? WHERE id = ?',
    ).run(next.collectionId, next.finish, next.language, next.condition, next.quantity + (twin?.quantity ?? 0), id)
    return getEntry(db, id)
  })
}

export function deleteEntry(db: DatabaseSync, id: number): void {
  const { changes } = db.prepare('DELETE FROM entries WHERE id = ?').run(id)
  if (changes === 0) throw entryNotFound()
}
