import type { DatabaseSync } from 'node:sqlite'
import { FINISHES, type Finish } from '../shared/collections.ts'
import type { Message } from '../shared/messages.ts'
import type { PriceBackfillStatus } from '../shared/prices.ts'
import { transaction } from './db.ts'
import { createDownloader, describeError } from './download.ts'
import { UserError } from './errors.ts'
import {
  type DailyPrices,
  IDENTIFIERS_URL,
  PRICES_URL,
  readCardPrices,
  readEuroPrices,
  readScryfallIds,
} from './mtgjson.ts'
import { type PriceChange, packPrices, pricesOn, toDate, unpackPrices } from './priceSeries.ts'
import { type PriceRow, SAVE_HISTORY } from './prices.ts'

const BATCH_SIZE = 100
const DAYS = 90
/** A day that only a few cards have a price for is a leftover in the file, not a day of price data. */
const MIN_SHARE_OF_BEST_DAY = 0.1

type ImportedCard = { id: string; prices: Record<Finish, DailyPrices> | null }

export type Backfill = {
  status(): PriceBackfillStatus
  /** Resolves when the backfill has ended, also when it failed. */
  run(): Promise<void>
}

/** Adds the prices of the last 90 days from MTGJSON. Days that this app has recorded itself stay as they are. */
export function createBackfill(db: DatabaseSync, fetchImpl: typeof fetch = fetch): Backfill {
  const mtgjson = createDownloader('MTGJSON', fetchImpl)
  let current: Promise<void> | null = null
  let percent = 0
  let error: Message | null = null

  async function load(): Promise<void> {
    const recorded = readDays(db)
    if (!recorded) throw new UserError({ id: 'loadCardsFirst' })
    const scryfallIds = await readScryfallIds(await mtgjson.open(IDENTIFIERS_URL))
    const file = await mtgjson.open(PRICES_URL, (received, size) => {
      if (size) percent = Math.min(99, Math.round((received / size) * 100))
    })

    const cardsPerDay = new Map<number, number>()
    const done = new Set<string>()
    let batch: ImportedCard[] = []
    const flush = () => {
      fillIn(db, batch, recorded, cardsPerDay)
      batch = []
    }
    for await (const [uuid, card] of readCardPrices(file)) {
      const id = scryfallIds.get(uuid)
      const prices = readEuroPrices(card)
      if (!id || !prices || done.has(id)) continue
      done.add(id)
      for (const day of new Set(FINISHES.flatMap((finish) => [...prices[finish].keys()]))) {
        cardsPerDay.set(day, (cardsPerDay.get(day) ?? 0) + 1)
      }
      batch.push({ id, prices })
      if (batch.length >= BATCH_SIZE) flush()
    }
    flush()
    if (!done.size) throw new UserError({ id: 'noEuroPrices' })

    for (const { id } of db.prepare('SELECT card_id AS id FROM price_history').all() as { id: string }[]) {
      if (done.has(id)) continue
      batch.push({ id, prices: null })
      if (batch.length >= BATCH_SIZE) {
        flush()
        await new Promise(setImmediate)
      }
    }
    flush()

    // Only now the new days become visible, so a backfill that stops halfway changes nothing.
    const enough = Math.max(...cardsPerDay.values()) * MIN_SHARE_OF_BEST_DAY
    const addDay = db.prepare(`INSERT OR IGNORE INTO price_days (day, source) VALUES (?, 'mtgjson')`)
    transaction(db, () => {
      for (const [day, cards] of cardsPerDay) if (day < recorded.latest && cards >= enough) addDay.run(day)
    })
  }

  return {
    status() {
      const recorded = readDays(db)
      const { known, latest } = recorded ?? { known: new Set<number>(), latest: 0 }
      return {
        state: current ? 'running' : error ? 'failed' : 'idle',
        percent,
        error,
        from: recorded ? toDate(Math.min(...known)) : null,
        missingDays: recorded ? DAYS - [...known].filter((day) => day >= latest - DAYS && day < latest).length : 0,
      }
    },
    run() {
      current ??= (async () => {
        percent = 0
        error = null
        try {
          await load()
        } catch (cause) {
          error = describeError('MTGJSON', cause)
        } finally {
          current = null
        }
      })()
      return current
    },
  }
}

type RecordedDays = { known: Set<number>; own: Set<number>; latest: number }

function readDays(db: DatabaseSync): RecordedDays | null {
  const rows = db.prepare('SELECT day, source FROM price_days').all() as { day: number; source: string }[]
  const own = new Set(rows.filter(({ source }) => source === 'scryfall').map(({ day }) => day))
  if (!own.size) return null
  return { known: new Set(rows.map(({ day }) => day)), own, latest: Math.max(...own) }
}

function fillIn(db: DatabaseSync, cards: ImportedCard[], recordedDays: RecordedDays, cardsPerDay: Map<number, number>) {
  const { known, own, latest } = recordedDays
  const days = [...new Set([...known, ...cardsPerDay.keys()])].filter((day) => day <= latest).sort((a, b) => a - b)

  const merge = (bytes: Uint8Array | null, imported: DailyPrices | undefined): Uint8Array | null => {
    const changes = unpackPrices(bytes)
    const before = pricesOn(changes, days)
    const merged: PriceChange[] = []
    for (const [index, day] of days.entries()) {
      const recorded = known.has(day) ? (before[index] ?? null) : null
      const cents = own.has(day) ? recorded : (imported?.get(day) ?? recorded)
      if (cents !== (merged.at(-1)?.cents ?? null)) merged.push({ day, cents })
    }
    return packPrices([...merged, ...changes.filter(({ day }) => day > latest)])
  }

  const find = db.prepare(
    'SELECT nonfoil, foil, etched FROM cards LEFT JOIN price_history ON card_id = id WHERE cards.id = ?',
  )
  const save = db.prepare(SAVE_HISTORY)
  transaction(db, () => {
    for (const { id, prices } of cards) {
      const row = find.get(id) as PriceRow | undefined
      if (!row) continue
      const [nonfoil, foil, etched] = FINISHES.map((finish) => merge(row[finish], prices?.[finish]))
      if (nonfoil || foil || etched) save.run(id, nonfoil ?? null, foil ?? null, etched ?? null)
    }
  })
}
