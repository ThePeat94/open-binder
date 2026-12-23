import type { DatabaseSync } from 'node:sqlite'
import type { Format } from '../shared/api.ts'
import type { DeckLine } from '../shared/deckText.ts'
import { normalizeName } from './scryfall.ts'
import { PRICE } from './summary.ts'

type Printing = { id: string; name: string }
export type FoundCard = Printing & {
  /** Says how the found card differs from the wanted one. */
  note: string | null
}
type Finder = {
  find(wanted: DeckLine): FoundCard | null
  /** The card with the most similar name, for typing mistakes. */
  suggest(name: string): Printing | null
}

/** Without a printing it takes one that is allowed in the format, if possible one the user owns or one with a price. */
export function createCardFinder(db: DatabaseSync, format: Format | null): Finder {
  const byNumber = db.prepare(
    'SELECT id, name FROM cards WHERE set_code = ? AND collector_number = ? COLLATE NOCASE LIMIT 1',
  )
  let knownNames: Map<string, string[]> | null = null
  const names = () => {
    knownNames ??= readNames(db)
    return knownNames
  }

  function choosePrinting(oracleIds: string[], setCode: string | null) {
    return db
      .prepare(
        `SELECT id, name, set_code FROM cards WHERE oracle_id IN (${oracleIds.map(() => '?').join(', ')})
         ORDER BY set_code = ? DESC, is_extra, json_extract(legalities, ?) IN ('legal', 'restricted') DESC,
                  EXISTS (SELECT 1 FROM entries WHERE card_id = cards.id) DESC, ${PRICE} IS NULL, preference DESC
         LIMIT 1`,
      )
      .get(...oracleIds, setCode, `$.${format ?? 'vintage'}`) as Printing & { set_code: string }
  }

  return {
    find({ name, fullName, setCode, collectorNumber }) {
      const numbered =
        setCode && collectorNumber ? (byNumber.get(setCode, collectorNumber) as Printing | undefined) : undefined
      if (numbered && namesOf(numbered.name).includes(normalizeName(name))) return { ...numbered, note: null }

      const byFullName = names().get(normalizeName(fullName))
      if (byFullName) return { ...choosePrinting(byFullName, null), note: null }
      const byName = names().get(normalizeName(name))
      if (byName) {
        const { set_code, ...printing } = choosePrinting(byName, setCode)
        const wanted = [setCode?.toUpperCase(), collectorNumber].filter(Boolean).join(' ')
        const isWanted = !setCode || (set_code === setCode && !collectorNumber)
        return { ...printing, note: isWanted ? null : `Auflage ${wanted} nicht gefunden, eine andere gewählt.` }
      }
      if (numbered) return { ...numbered, note: `Name unbekannt, nach Set und Nummer ist es „${numbered.name}“.` }
      return null
    },
    suggest(name) {
      const closest = findClosest(normalizeName(name), names().keys())
      const oracleIds = closest === null ? undefined : names().get(closest)
      if (!oracleIds) return null
      const { id, name: found } = choosePrinting(oracleIds, null)
      return { id, name: found }
    },
  }
}

/** Double-faced and split cards are known by both names together and by the front name. */
const namesOf = (name: string) => [normalizeName(name), normalizeName(name.split(' // ')[0] ?? '')]

function readNames(db: DatabaseSync): Map<string, string[]> {
  const rows = db.prepare('SELECT DISTINCT oracle_id AS oracleId, name FROM cards').all() as {
    oracleId: string
    name: string
  }[]
  const names = new Map<string, string[]>()
  for (const { oracleId, name } of rows) {
    for (const key of new Set(namesOf(name))) {
      if (key) names.set(key, [...(names.get(key) ?? []), oracleId])
    }
  }
  return names
}

export function findClosest(wanted: string, names: Iterable<string>): string | null {
  if (!wanted) return null
  let closest: string | null = null
  let limit = Math.ceil(wanted.length / 3) + 1
  let longer: string | null = null
  for (const name of names) {
    if (name.startsWith(`${wanted} `) && (!longer || name.length < longer.length)) longer = name
    if (Math.abs(name.length - wanted.length) >= limit) continue
    const distance = editDistance(wanted, name, limit)
    if (distance < limit) {
      limit = distance
      closest = name
    }
  }
  return limit <= 2 ? (closest ?? longer) : (longer ?? closest)
}

/** Stops at `limit`, since only the closest name matters. */
function editDistance(a: string, b: string, limit: number): number {
  const row = new Uint8Array(b.length + 1).map((_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = i - 1
    let smallest = i
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const above = row[j] as number
      const changed = diagonal + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1)
      const value = Math.min(changed, above + 1, (row[j - 1] as number) + 1)
      row[j] = value
      diagonal = above
      if (value < smallest) smallest = value
    }
    if (smallest >= limit) return limit
  }
  return row[b.length] as number
}
