import { createInterface } from 'node:readline'
import type { DatabaseSync } from 'node:sqlite'
import { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import type { ImportStatus } from '../shared/api.ts'
import { getMeta, replaceCards, setMeta, transaction } from './db.ts'
import { toDay } from './priceSeries.ts'
import { isRecorded, recordPrices } from './prices.ts'
import { type CardRow, type ScryfallCard, toCardRow } from './scryfall.ts'

const BULK_URL = 'https://api.scryfall.com/bulk-data/default-cards'
const HEADERS = { 'User-Agent': 'MtgDeckTracker/0.1', Accept: 'application/json;q=0.9,*/*;q=0.8' }
const BATCH_SIZE = 1000
const MIN_SHARE_OF_PREVIOUS = 0.5

type BulkObject = { updated_at: string; jsonl_download_uri: string; compressed_size: number }

export type Importer = {
  status(): ImportStatus
  /** Resolves when the import has ended, also when it failed. */
  run(): Promise<void>
  /** Loads new prices at most once a day. Stays silent when that fails and leaves the very first import to the user. */
  refresh(): Promise<void>
}

export function createImporter(db: DatabaseSync, fetchImpl: typeof fetch = fetch): Importer {
  let current: Promise<void> | null = null
  let percent = 0
  let error: string | null = null
  let silent = false

  const countCards = () => (db.prepare('SELECT count(*) AS n FROM cards').get() as { n: number }).n

  async function load(): Promise<void> {
    const bulk = (await (await request(fetchImpl, BULK_URL)).json()) as BulkObject
    if (!bulk.jsonl_download_uri) throw new Error('Scryfall liefert keinen Download-Link für die Kartendaten.')
    const updatedAt = getMeta(db, 'cards_updated_at')
    if (bulk.updated_at === updatedAt) return
    if (silent && updatedAt && toDay(bulk.updated_at) <= toDay(updatedAt)) return

    const download = await request(fetchImpl, bulk.jsonl_download_uri)
    if (!download.body) throw new Error('Der Download der Kartendaten war leer.')
    const lines = createInterface({
      input: await gunzipIfNeeded(
        trackBytes(download.body, (bytes) => {
          percent = Math.min(99, Math.round((bytes / bulk.compressed_size) * 100))
        }),
      ),
      crlfDelay: Infinity,
    })

    db.exec('DROP TABLE IF EXISTS cards_next')
    db.exec('CREATE TABLE cards_next AS SELECT * FROM cards WHERE 0')
    const columns = (db.prepare('PRAGMA table_info(cards)').all() as { name: string }[]).map((column) => column.name)
    const insert = db.prepare(
      `INSERT INTO cards_next (${columns.join(', ')}) VALUES (${columns.map((name) => `:${name}`).join(', ')})`,
    )
    let batch: CardRow[] = []
    let total = 0
    const flush = () => {
      transaction(db, () => {
        for (const row of batch) insert.run(row)
      })
      total += batch.length
      batch = []
    }
    for await (const line of lines) {
      if (!line.trim()) continue
      const row = toCardRow(JSON.parse(line) as ScryfallCard)
      if (row) batch.push(row)
      if (batch.length >= BATCH_SIZE) flush()
    }
    flush()

    if (total === 0 || total < countCards() * MIN_SHARE_OF_PREVIOUS) {
      throw new Error(`Die neuen Kartendaten sind unvollständig (${total} Karten). Die bisherigen bleiben erhalten.`)
    }
    await replaceCards(db, 'cards_next')
    setMeta(db, 'cards_updated_at', bulk.updated_at)
    await recordPrices(db)
  }

  function start(work: () => Promise<void>): Promise<void> {
    current ??= (async () => {
      percent = 0
      error = null
      try {
        await work()
      } catch (cause) {
        if (!silent) error = describe(cause)
      } finally {
        db.exec('DROP TABLE IF EXISTS cards_next')
        current = null
      }
    })()
    return current
  }

  return {
    status: () => ({
      state: current ? 'running' : error ? 'failed' : 'idle',
      percent,
      error,
      cards: countCards(),
      dataFrom: getMeta(db, 'cards_updated_at'),
    }),
    run() {
      silent = false
      return start(load)
    },
    async refresh() {
      const updatedAt = getMeta(db, 'cards_updated_at')
      if (current || !updatedAt) return
      const seeded = isRecorded(db, toDay(updatedAt))
      if (seeded && toDay(updatedAt) >= toDay(new Date())) return
      silent = true
      await start(async () => {
        if (!seeded) await recordPrices(db)
        if (toDay(updatedAt) < toDay(new Date())) await load()
      })
    },
  }
}

async function request(fetchImpl: typeof fetch, url: string): Promise<Response> {
  const response = await fetchImpl(url, { headers: HEADERS })
  if (!response.ok) throw new Error(`Scryfall antwortet mit Status ${response.status}.`)
  return response
}

async function* trackBytes(body: ReadableStream<Uint8Array>, onBytes: (total: number) => void) {
  let total = 0
  for await (const chunk of body) {
    total += chunk.byteLength
    onBytes(total)
    yield chunk
  }
}

async function gunzipIfNeeded(source: AsyncGenerator<Uint8Array>): Promise<Readable> {
  let head = Buffer.alloc(0)
  while (head.length < 2) {
    const { value, done } = await source.next()
    if (done) break
    head = Buffer.concat([head, value])
  }
  const whole = Readable.from(
    (async function* () {
      yield head
      yield* source
    })(),
  )
  if (head[0] !== 0x1f || head[1] !== 0x8b) return whole
  const gunzip = createGunzip()
  whole.on('error', (cause) => gunzip.destroy(cause))
  return whole.pipe(gunzip)
}

function describe(cause: unknown): string {
  if (cause instanceof TypeError && cause.message === 'fetch failed') {
    return 'Scryfall ist nicht erreichbar. Prüfe die Internetverbindung.'
  }
  return cause instanceof Error ? cause.message : String(cause)
}
