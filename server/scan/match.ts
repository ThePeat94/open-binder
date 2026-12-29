import type { DatabaseSync } from 'node:sqlite'
import type { ScanCandidate, ScanPrinting, ScanResult } from '../../shared/scan/api.ts'
import type { Hash } from '../../shared/scan/hash.ts'
import type { CardRow } from '../scryfall.ts'
import { toSummary } from '../summary.ts'
import type { Artwork } from './artworks.ts'
import type { HashIndex } from './nearest.ts'

/** `npm run scan:measure` shows how close unrelated pictures come: rarely below 60 bits, never below 46 so far. */
const SURE_DISTANCE = 46
export const MAX_DISTANCE = 66
/** So much closer than any other card a sure result has to be. */
const SURE_LEAD = 12
/** The same illustration in another frame is only a little farther away. */
const SAME_LOOK_SLACK = 10
const NEAREST_ARTWORKS = 24
const MAX_CANDIDATES = 5

type OwnedCardRow = CardRow & { owned: number }

/** `other` is the distance of the closest different card. */
export function rateMatch(distance: number, other: number): ScanResult['confidence'] {
  if (distance > MAX_DISTANCE) return 'none'
  return distance <= SURE_DISTANCE && other - distance >= SURE_LEAD ? 'sure' : 'unsure'
}

export function matchScan(db: DatabaseSync, index: HashIndex<Artwork>, hashes: Hash[]): ScanResult {
  const printingsOf = db.prepare(
    `SELECT cards.*, coalesce(owned_prints.quantity, 0) AS owned
     FROM cards LEFT JOIN owned_prints ON owned_prints.card_id = cards.id
     WHERE illustration_id = ? ORDER BY is_extra, released_at DESC, set_code, id`,
  )
  const candidates = new Map<string, ScanCandidate>()
  const listed = new Set<string>()
  for (const { key, distance, hash } of index.nearest(hashes, MAX_DISTANCE, NEAREST_ARTWORKS)) {
    const rows = printingsOf.all(key.illustrationId) as OwnedCardRow[]
    for (const [oracleId, sameLook] of cardsWith(key.look, rows)) {
      const { name } = sameLook[0] as OwnedCardRow
      const candidate = candidates.get(oracleId) ?? { oracleId, name, distance, hash, printings: [] }
      candidates.set(oracleId, candidate)
      const listKey = `${oracleId} ${key.illustrationId}`
      if (!listed.has(listKey)) {
        candidate.printings.push(...rows.filter((row) => row.oracle_id === oracleId).map(toScanPrinting))
        listed.add(listKey)
      }
      if (distance > candidate.distance + SAME_LOOK_SLACK) continue
      const ids = new Set(sameLook.map(({ id }) => id))
      for (const printing of candidate.printings) printing.sameLook ||= ids.has(printing.id)
    }
  }

  const found = [...candidates.values()].slice(0, MAX_CANDIDATES)
  for (const { printings } of found) printings.sort((a, b) => Number(b.sameLook) - Number(a.sameLook))
  return {
    confidence: rateMatch(found[0]?.distance ?? Infinity, found[1]?.distance ?? Infinity),
    candidates: found,
  }
}

/** Art cards and tokens reuse pictures of real cards. They only count when no real card looks like this. */
function cardsWith(look: string, rows: OwnedCardRow[]): Map<string, OwnedCardRow[]> {
  const sameLook = rows.filter((row) => row.look === look)
  const real = sameLook.filter((row) => !row.is_extra)
  return Map.groupBy(real.length ? real : sameLook, (row) => row.oracle_id)
}

function toScanPrinting(row: OwnedCardRow): ScanPrinting {
  return {
    ...toSummary(row),
    thumb: row.image_thumb ?? row.image_grid,
    prices: { nonfoil: row.eur, foil: row.eur_foil, etched: row.eur_etched },
    owned: row.owned,
    releasedAt: row.released_at,
    sameLook: false,
  }
}
