import { createInterface } from 'node:readline'
import type { DatabaseSync } from 'node:sqlite'
import type { ImportStatus } from '../shared/api.ts'
import type { Message } from '../shared/messages.ts'
import { getMeta, lacksCardData, replaceCards, setMeta, transaction } from './db.ts'
import { createDownloader, describeError } from './download.ts'
import { UserError } from './errors.ts'
import { toDay } from './priceSeries.ts'
import { isRecorded, recordPrices } from './prices.ts'
import { lacksSets, type ScryfallSet, saveSets } from './releases.ts'
import { type CardRow, type ScryfallCard, toCardRow } from './scryfall.ts'

const BULK_URL = 'https://api.scryfall.com/bulk-data/default-cards'
const SETS_URL = 'https://api.scryfall.com/sets'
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
  const scryfall = createDownloader('Scryfall', fetchImpl)
  let current: Promise<void> | null = null
  let percent = 0
  let error: Message | null = null
  let silent = false

  const countCards = () => (db.prepare('SELECT count(*) AS n FROM cards').get() as { n: number }).n

  /** Returns whether there were new cards. */
  async function loadCards(): Promise<boolean> {
    const bulk = (await (await scryfall.request(BULK_URL)).json()) as BulkObject
    if (!bulk.jsonl_download_uri) throw new UserError({ id: 'noDownloadLink' })
    const updatedAt = getMeta(db, 'cards_updated_at')
    if (!lacksCardData(db)) {
      if (bulk.updated_at === updatedAt) return false
      if (silent && updatedAt && toDay(bulk.updated_at) <= toDay(updatedAt)) return false
    }

    const lines = createInterface({
      input: await scryfall.open(bulk.jsonl_download_uri, (received) => {
        percent = Math.min(99, Math.round((received / bulk.compressed_size) * 100))
      }),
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
      throw new UserError({ id: 'incompleteCards', cards: total })
    }
    await replaceCards(db, 'cards_next')
    setMeta(db, 'cards_updated_at', bulk.updated_at)
    db.exec("DELETE FROM meta WHERE key = 'cards_incomplete'")
    await recordPrices(db)
    return true
  }

  async function loadSets(): Promise<void> {
    try {
      const { data } = (await (await scryfall.request(SETS_URL)).json()) as { data: ScryfallSet[] }
      saveSets(db, data)
    } catch {
      // The cards are complete without it, and the sets stay together as they were.
    }
  }

  async function load(withCards: boolean): Promise<void> {
    const hasNewCards = withCards && (await loadCards())
    if (hasNewCards || lacksSets(db)) await loadSets()
  }

  function start(work: () => Promise<void>): Promise<void> {
    current ??= (async () => {
      percent = 0
      error = null
      try {
        await work()
      } catch (cause) {
        if (!silent) error = describeError('Scryfall', cause)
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
      return start(() => load(true))
    },
    async refresh() {
      const updatedAt = getMeta(db, 'cards_updated_at')
      if (current || !updatedAt) return
      const seeded = isRecorded(db, toDay(updatedAt))
      const outdated = toDay(updatedAt) < toDay(new Date()) || lacksCardData(db)
      if (seeded && !outdated && !lacksSets(db)) return
      silent = true
      await start(async () => {
        if (!seeded) await recordPrices(db)
        await load(outdated)
      })
    },
  }
}
