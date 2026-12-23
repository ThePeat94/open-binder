import type { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import type { ArtworkStatus } from '../../shared/scan/api.ts'
import { HASH_BITS, type Hash, hashArtwork } from '../../shared/scan/hash.ts'
import { getMeta, lacksIllustrations, setMeta, transaction } from '../db.ts'
import { HEADERS } from '../download.ts'
import { UserError } from '../errors.ts'
import { createHashIndex, type HashIndex } from './nearest.ts'

const PARALLEL_DOWNLOADS = 8
const SAVE_EVERY = 100
const TIMEOUT = 15_000
const MAX_PIXELS = 1_000_000
const MAX_FAILURES_IN_A_ROW = 24
const STARTED = 'artworks_started'

export type Artwork = { illustrationId: string; look: string }
type PendingArtwork = Artwork & { url: string }

export type ArtworkIndex = {
  status(): ArtworkStatus
  /** Resolves when all pictures were tried, also when it failed. */
  run(): Promise<void>
  /** Goes on after a restart and adds new cards, but leaves the very first start to the user. */
  resume(): Promise<void>
  hashes(): HashIndex<Artwork>
}

export function createArtworkIndex(db: DatabaseSync, fetchImpl: typeof fetch = fetch, retryDelay = 1000): ArtworkIndex {
  let current: Promise<void> | null = null
  let progress = { artworks: 0, hashed: 0 }
  let skipped = 0
  let error: string | null = null
  let index: HashIndex<Artwork> | null = null

  const needsCardData = () => lacksIllustrations(db) || !db.prepare('SELECT 1 FROM cards LIMIT 1').get()
  const hashes = () => {
    index ??= loadHashes(db)
    return index
  }

  async function load(): Promise<void> {
    const pending = listPending(db)
    const insert = db.prepare('INSERT OR REPLACE INTO artwork_hashes (illustration_id, look, hash) VALUES (?, ?, ?)')
    let batch: { artwork: Artwork; hash: Hash }[] = []
    let failuresInARow = 0
    let stop: unknown = null
    const save = () => {
      const saved = batch
      batch = []
      transaction(db, () => {
        for (const { artwork, hash } of saved) insert.run(artwork.illustrationId, artwork.look, toBlob(hash))
      })
      for (const { artwork, hash } of saved) hashes().add(artwork, hash)
      progress.hashed += saved.length
    }
    const work = async () => {
      for (let artwork = pending.pop(); artwork && !stop; artwork = pending.pop()) {
        try {
          const hash = await hashPicture(await download(fetchImpl, artwork.url, retryDelay))
          batch.push({ artwork, hash })
          failuresInARow = 0
          if (batch.length >= SAVE_EVERY) save()
        } catch (cause) {
          skipped++
          failuresInARow++
          if (failuresInARow >= MAX_FAILURES_IN_A_ROW) stop = cause
        }
      }
    }
    hashes()
    await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, work))
    if (batch.length) save()
    if (stop)
      throw new Error('Die Bilder lassen sich gerade nicht laden. Prüfe die Internetverbindung.', { cause: stop })
  }

  function run(): Promise<void> {
    if (needsCardData()) throw new UserError('Aktualisiere zuerst einmal die Kartendaten.', 409)
    setMeta(db, STARTED, 'true')
    current ??= (async () => {
      progress = countArtworks(db)
      skipped = 0
      error = null
      try {
        await load()
      } catch (cause) {
        error = cause instanceof Error ? cause.message : String(cause)
      } finally {
        current = null
      }
    })()
    return current
  }

  return {
    hashes,
    run,
    status() {
      if (!current) progress = countArtworks(db)
      const { artworks, hashed } = progress
      return {
        state: current ? 'running' : error ? 'failed' : 'idle',
        percent: artworks ? Math.floor((hashed / artworks) * 100) : 0,
        error,
        artworks,
        hashed,
        skipped,
        needsCardData: needsCardData(),
      }
    },
    async resume() {
      if (current || needsCardData() || !getMeta(db, STARTED)) return
      const { artworks, hashed } = countArtworks(db)
      if (error || hashed + skipped < artworks) await run()
    },
  }
}

const ARTWORKS = `SELECT illustration_id, look, image_thumb, released_at, max(preference) FROM cards
  WHERE image_thumb IS NOT NULL GROUP BY illustration_id, look`

/** The newest cards come last, because pictures are taken from the end. */
function listPending(db: DatabaseSync): PendingArtwork[] {
  return db
    .prepare(
      `SELECT illustration_id AS illustrationId, look, image_thumb AS url
       FROM (${ARTWORKS}) LEFT JOIN artwork_hashes USING (illustration_id, look)
       WHERE hash IS NULL ORDER BY released_at`,
    )
    .all() as PendingArtwork[]
}

function countArtworks(db: DatabaseSync): { artworks: number; hashed: number } {
  return db
    .prepare(
      `SELECT count(*) AS artworks, count(hash) AS hashed
       FROM (${ARTWORKS}) LEFT JOIN artwork_hashes USING (illustration_id, look)`,
    )
    .get() as { artworks: number; hashed: number }
}

function loadHashes(db: DatabaseSync): HashIndex<Artwork> {
  const index = createHashIndex<Artwork>()
  // Not iterate(): Node 23 may drop the statement while its rows are still being read.
  const rows = db.prepare('SELECT illustration_id AS illustrationId, look, hash FROM artwork_hashes').all()
  for (const { hash, ...artwork } of rows as (Artwork & { hash: Uint8Array })[]) {
    index.add(artwork, new Uint32Array(Uint8Array.from(hash).buffer))
  }
  return index
}

const toBlob = (hash: Hash) => new Uint8Array(hash.buffer, hash.byteOffset, HASH_BITS / 8)

async function download(fetchImpl: typeof fetch, url: string, retryDelay: number): Promise<ArrayBuffer> {
  const { protocol, hostname } = new URL(url)
  if (protocol !== 'https:' || !hostname.endsWith('.scryfall.io')) throw new Error(`Unerwartete Bildadresse: ${url}`)
  for (let attempt = 1; ; attempt++) {
    const response = await fetchImpl(url, { headers: HEADERS, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT) })
    if (response.ok) return response.arrayBuffer()
    const isTemporary = response.status === 429 || response.status >= 500
    if (!isTemporary || attempt === 3) throw new Error(`Scryfall antwortet mit Status ${response.status}.`)
    await new Promise((resolve) => setTimeout(resolve, retryDelay * attempt))
  }
}

async function hashPicture(file: ArrayBuffer): Promise<Hash> {
  const { data, info } = await sharp(file, { limitInputPixels: MAX_PIXELS })
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return hashArtwork({ data, width: info.width, height: info.height })
}
