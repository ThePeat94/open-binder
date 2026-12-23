import { HASH_WORDS, type Hash } from '../../shared/scan/hash.ts'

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

function countBits(value: number): number {
  let bits = value - ((value >>> 1) & 0x55555555)
  bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333)
  return Math.imul((bits + (bits >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24
}
