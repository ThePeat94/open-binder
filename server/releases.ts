import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './db.ts'

export type ScryfallSet = { code: string; name: string; released_at?: string; parent_set_code?: string }

export const lacksSets = (db: DatabaseSync) => db.prepare('SELECT 1 FROM sets LIMIT 1').get() === undefined

/** Commander decks, promos and tokens name the set they belong to as their parent. The topmost one stands for the release. */
export function saveSets(db: DatabaseSync, sets: ScryfallSet[]): void {
  const byCode = new Map(sets.map((set) => [set.code, set]))
  const releaseOf = (set: ScryfallSet): string => {
    const parent = byCode.get(set.parent_set_code ?? '')
    return parent ? releaseOf(parent) : set.code
  }
  const insert = db.prepare('INSERT INTO sets (code, name, released_at, release_code) VALUES (?, ?, ?, ?)')
  transaction(db, () => {
    db.exec('DELETE FROM sets')
    for (const set of sets) insert.run(set.code, set.name, set.released_at ?? null, releaseOf(set))
  })
}
