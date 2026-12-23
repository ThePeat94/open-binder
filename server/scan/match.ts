import type { DatabaseSync } from 'node:sqlite'
import type { ScanCandidate, ScanPrinting, ScanResult } from '../../shared/scan/api.ts'
import type { Hash } from '../../shared/scan/hash.ts'
import type { CardRow } from '../scryfall.ts'
import { toSummary } from '../summary.ts'
import type { Artwork } from './artworks.ts'
import type { HashIndex } from './nearest.ts'

/** `npm run scan:measure` shows how close unrelated pictures come: rarely below 60 bits, never below 46 so far. */
const SURE_DISTANCE = 46
const MAX_DISTANCE = 66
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
     WHERE illustration_id = ? ORDER BY released_at DESC, set_code, id`,
  )
  const candidates = new Map<string, ScanCandidate>()
  const seen = new Set<string>()
  for (const { key, distance, hash } of index.nearest(hashes, MAX_DISTANCE, NEAREST_ARTWORKS)) {
    const isNewIllustration = !seen.has(key.illustrationId)
    seen.add(key.illustrationId)
    const rows = printingsOf.all(key.illustrationId) as OwnedCardRow[]
    const card = rows[0]
    if (!card) continue
    const candidate = candidates.get(card.oracle_id) ?? {
      oracleId: card.oracle_id,
      name: card.name,
      distance,
      hash,
      printings: [],
    }
    candidates.set(card.oracle_id, candidate)
    if (isNewIllustration) candidate.printings.push(...rows.map(toScanPrinting))
    if (distance > candidate.distance + SAME_LOOK_SLACK) continue
    const sameLook = new Set(rows.filter((row) => row.look === key.look).map((row) => row.id))
    for (const printing of candidate.printings) printing.sameLook ||= sameLook.has(printing.id)
  }

  const found = [...candidates.values()].slice(0, MAX_CANDIDATES)
  for (const { printings } of found) printings.sort((a, b) => Number(b.sameLook) - Number(a.sameLook))
  return {
    confidence: rateMatch(found[0]?.distance ?? Infinity, found[1]?.distance ?? Infinity),
    candidates: found,
  }
}

function toScanPrinting(row: OwnedCardRow): ScanPrinting {
  return {
    ...toSummary(row),
    owned: row.owned,
    releasedAt: row.released_at,
    sameLook: false,
  }
}
