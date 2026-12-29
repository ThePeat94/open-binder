import type { ScanResult } from '../../src/shared/scan/api.ts'
import { countBits, HASH_WORDS, type Hash } from '../../src/shared/scan/hash.ts'

/** Searches like the server and has the same limits, see backend/internal/scan. */
const SURE_DISTANCE = 46
export const MAX_DISTANCE = 66
const SURE_LEAD = 12

/** Unrelated pictures differ in about half of these low, most reliable frequencies. */
const PREVIEW_WORDS = 2
const PREVIEW_LIMIT = 22

export type Nearest<Key> = { key: Key; distance: number; hash: number }

export type HashIndex<Key> = {
  readonly size: number
  add(key: Key, hash: Hash): void
  /** The entries closest to any of the hashes, closest first. */
  nearest(hashes: Hash[], maxDistance: number, limit: number): Nearest<Key>[]
}

export function createHashIndex<Key>(): HashIndex<Key> {
  const keys: Key[] = []
  let words = new Uint32Array(1024 * HASH_WORDS)

  return {
    get size() {
      return keys.length
    },
    add(key, hash) {
      const offset = keys.length * HASH_WORDS
      if (offset === words.length) {
        const larger = new Uint32Array(words.length * 2)
        larger.set(words)
        words = larger
      }
      words.set(hash, offset)
      keys.push(key)
    },
    nearest(hashes, maxDistance, limit) {
      const best = new Map<number, Nearest<Key>>()
      hashes.forEach((hash, number) => {
        for (let entry = 0; entry < keys.length; entry++) {
          const offset = entry * HASH_WORDS
          let distance = 0
          for (let word = 0; word < PREVIEW_WORDS; word++) {
            distance += countBits((words[offset + word] as number) ^ (hash[word] as number))
          }
          if (distance > PREVIEW_LIMIT) continue
          for (let word = PREVIEW_WORDS; word < HASH_WORDS; word++) {
            distance += countBits((words[offset + word] as number) ^ (hash[word] as number))
          }
          if (distance > maxDistance || distance >= (best.get(entry)?.distance ?? Infinity)) continue
          best.set(entry, { key: keys[entry] as Key, distance, hash: number })
        }
      })
      return [...best.values()].sort((a, b) => a.distance - b.distance).slice(0, limit)
    },
  }
}

/** `other` is the distance of the closest different card. */
export function rateMatch(distance: number, other: number): ScanResult['confidence'] {
  if (distance > MAX_DISTANCE) return 'none'
  return distance <= SURE_DISTANCE && other - distance >= SURE_LEAD ? 'sure' : 'unsure'
}
