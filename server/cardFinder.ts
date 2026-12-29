import type { DatabaseSync } from 'node:sqlite'
import type { Deck } from '../shared/decks.ts'
import type { Message } from '../shared/messages.ts'
import { normalizeName } from './scryfall.ts'
import { FOR_DECKS } from './summary.ts'

type WantedCard = {
  name: string
  /** The name with everything behind it, because some names end in brackets themselves. */
  fullName?: string
  /** Code or name of the set. */
  set?: string | null
  /** Helps when the app where the list comes from has its own codes. */
  setName?: string
  number?: string | null
  scryfallId?: string
}
type Printing = { id: string; name: string; finishes: string }
type FoundCard = Printing & {
  /** How the found card differs from the wanted one. */
  differs: null | 'number' | 'set' | 'name'
}
type CardFinder = {
  find(wanted: WantedCard): FoundCard | null
  /** The card with the most similar name, for typing mistakes. */
  suggest(name: string): Printing | null
}

/**
 * Without a printing it takes the one with the most copies in the deck, or in the collections when the cards are not for
 * a deck. Otherwise it takes a regular cheap one.
 */
export function createCardFinder(db: DatabaseSync, deck?: Pick<Deck, 'id' | 'format'>): CardFinder {
  const byId = db.prepare('SELECT id, name, finishes FROM cards WHERE id = ?')
  const byNumber = db.prepare(
    'SELECT id, name, finishes FROM cards WHERE set_code = ? AND collector_number = ? COLLATE NOCASE LIMIT 1',
  )
  const flavorOf = db.prepare('SELECT flavor_name AS name FROM cards WHERE id = ? AND flavor_name IS NOT NULL')
  const best = db.prepare(
    `SELECT id, name, finishes, set_code = :set AS inSet FROM cards
     WHERE oracle_id IN (SELECT value FROM json_each(:oracleIds))
     ORDER BY inSet DESC, is_extra, json_extract(legalities, :format) IN ('legal', 'restricted') DESC,
              (SELECT sum(quantity) FROM deck_cards WHERE deck_id = :deck AND card_id = cards.id) DESC,
              (SELECT sum(quantity) FROM entries WHERE :deck IS NULL AND card_id = cards.id) DESC,
              ${FOR_DECKS} DESC
     LIMIT 1`,
  )
  let knownNames: Map<string, string[]> | null = null
  const names = () => {
    knownNames ??= readNames(db)
    return knownNames
  }
  let knownSets: Map<string, string> | null = null
  const findSet = (...names: (string | null | undefined)[]) => {
    knownSets ??= readSets(db)
    for (const name of names) {
      const code = name && knownSets.get(name.toLowerCase())
      if (code) return code
    }
    return ''
  }
  function isCalled({ id, name }: Printing, wanted: string): boolean {
    const flavor = flavorOf.get(id) as { name: string } | undefined
    return [name, ...(flavor ? [flavor.name] : [])].flatMap(namesOf).includes(normalizeName(wanted))
  }
  function choosePrinting(oracleIds: string[], set: string) {
    const { inSet, ...printing } = best.get({
      oracleIds: JSON.stringify(oracleIds),
      set,
      format: `$.${deck?.format ?? 'vintage'}`,
      deck: deck?.id ?? null,
    }) as Printing & { inSet: number }
    return { inSet: inSet === 1, printing }
  }

  return {
    find({ name, fullName, set, setName, number, scryfallId }) {
      const exact = scryfallId && (byId.get(scryfallId.toLowerCase()) as Printing | undefined)
      if (exact) return { ...exact, differs: null }
      const setCode = findSet(set, setName)
      const numbered = setCode && number ? (byNumber.get(setCode, number) as Printing | undefined) : undefined
      if (numbered && (!name || isCalled(numbered, name))) return { ...numbered, differs: null }
      const byFullName = fullName && names().get(normalizeName(fullName))
      if (byFullName) return { ...choosePrinting(byFullName, '').printing, differs: null }
      const byName = names().get(normalizeName(name))
      if (byName) {
        const { inSet, printing } = choosePrinting(byName, setCode)
        return { ...printing, differs: (set || setName) && !inSet ? 'set' : number ? 'number' : null }
      }
      return numbered ? { ...numbered, differs: 'name' } : null
    },
    suggest(name) {
      const closest = findClosest(normalizeName(name), names().keys())
      const oracleIds = closest === null ? undefined : names().get(closest)
      return oracleIds ? choosePrinting(oracleIds, '').printing : null
    },
  }
}

export function describeDifference({ differs, name }: FoundCard, set = '', number: string | null = null): Message {
  if (differs === 'name') return { id: 'otherName', card: name }
  return { id: 'otherPrinting', printing: [set, number].filter(Boolean).join(' ') }
}

/** Sets by their code and by their name. */
function readSets(db: DatabaseSync): Map<string, string> {
  const sets = db.prepare('SELECT DISTINCT set_code AS code, set_name AS name FROM cards').all() as {
    code: string
    name: string
  }[]
  return new Map([
    ...sets.map(({ code, name }) => [name.toLowerCase(), code] as const),
    ...sets.map(({ code }) => [code, code] as const),
  ])
}

/** Double-faced and split cards are known by both names together and by the front name. */
const namesOf = (name: string) => [normalizeName(name), normalizeName(name.split(' // ')[0] ?? '')]

/** A name that is only printed on some copies of a card counts when no other card is really called like that. */
function readNames(db: DatabaseSync): Map<string, string[]> {
  const read = (column: 'name' | 'flavor_name') => {
    const rows = db
      .prepare(`SELECT DISTINCT oracle_id AS oracleId, ${column} AS name FROM cards WHERE ${column} IS NOT NULL`)
      .all() as { oracleId: string; name: string }[]
    const names = new Map<string, string[]>()
    for (const { oracleId, name } of rows) {
      for (const key of new Set(namesOf(name))) {
        if (key) names.set(key, [...(names.get(key) ?? []), oracleId])
      }
    }
    return names
  }
  return new Map([...read('flavor_name'), ...read('name')])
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
