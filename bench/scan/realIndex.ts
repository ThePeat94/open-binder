import { DatabaseSync } from 'node:sqlite'
import { createHashIndex } from '../../server/scan/nearest.ts'

/** Shows with the real artworks how close different cards come to each other, to check the limits in server/scan/match.ts. */
const path = process.argv[2] ?? 'data/cards.db'
const SAMPLES = 1000

const db = new DatabaseSync(path, { readOnly: true })
const rows = db
  .prepare(
    `SELECT hash, min(oracle_id) AS oracleId, min(name) AS name
     FROM artwork_hashes JOIN cards USING (illustration_id, look) GROUP BY illustration_id, look`,
  )
  .all() as { hash: Uint8Array; oracleId: string; name: string }[]
if (!rows.length) throw new Error(`${path} holds no artworks yet.`)

const toHash = (blob: Uint8Array) => new Uint32Array(Uint8Array.from(blob).buffer)
const index = createHashIndex<(typeof rows)[number]>()
for (const row of rows) index.add(row, toHash(row.hash))

const step = Math.max(1, Math.floor(rows.length / SAMPLES))
const closest = rows
  .filter((_, position) => position % step === 0)
  .map((row) => {
    const other = index.nearest([toHash(row.hash)], 256, 200).find(({ key }) => key.oracleId !== row.oracleId)
    return { distance: other?.distance ?? 256, card: row.name, looksLike: other?.key.name ?? '' }
  })
  .sort((a, b) => a.distance - b.distance)

console.log(`${rows.length} artworks, ${closest.length} of them compared with all others`)
for (const limit of [20, 30, 40, 46, 50, 60, 66]) {
  const share = closest.filter(({ distance }) => distance <= limit).length / closest.length
  console.log(`another card within ${limit} bits: ${(share * 100).toFixed(1)} %`)
}
console.table(closest.slice(0, 15))
