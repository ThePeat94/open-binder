import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { FINISHES, type Finish } from '../shared/collections.ts'
import { toCents, toDay } from './priceSeries.ts'

const API = 'https://mtgjson.com/api/v5'
export const PRICES_URL = `${API}/AllPrices.json.gz`
export const IDENTIFIERS_URL = `${API}/csv/cardIdentifiers.csv.gz`

const QUOTE = 34
const COMMA = 44
const OPEN_BRACKET = 91
const BACKSLASH = 92
const CLOSE_BRACKET = 93
const OPEN_BRACE = 123
const CLOSE_BRACE = 125

type FinishName = 'normal' | 'foil' | 'etched'
type CardPrices = {
  paper?: { cardmarket?: { currency?: string; retail?: Partial<Record<FinishName, Record<string, unknown>>> } }
}

const FINISH_NAME: Record<Finish, FinishName> = { nonfoil: 'normal', foil: 'foil', etched: 'etched' }

/** Cents by day. */
export type DailyPrices = Map<number, number>

/**
 * Reads `{"meta": {…}, "data": {"<uuid>": {…}, …}}` card by card. Parsed as a whole the file would need several
 * gigabytes of memory and is longer than a JavaScript string can be.
 */
export async function* readCardPrices(file: AsyncIterable<Uint8Array>): AsyncGenerator<[uuid: string, CardPrices]> {
  let depth = 0
  let inString = false
  let escaped = false
  let pieces: Uint8Array[] = []
  for await (const chunk of file) {
    let start = 0
    for (let index = 0; index < chunk.length; index++) {
      const byte = chunk[index] as number
      if (inString) {
        if (escaped) escaped = false
        else if (byte === BACKSLASH) escaped = true
        else if (byte === QUOTE) inString = false
      } else if (byte === QUOTE) {
        inString = true
      } else if (byte === OPEN_BRACE || byte === OPEN_BRACKET) {
        depth += 1
        if (depth === 2) {
          pieces = []
          start = index + 1
        }
      } else if (byte === COMMA && depth === 2) {
        pieces = []
        start = index + 1
      } else if (byte === CLOSE_BRACE || byte === CLOSE_BRACKET) {
        depth -= 1
        if (depth === 2) {
          pieces.push(chunk.subarray(start, index + 1))
          const [entry] = Object.entries(JSON.parse(`{${Buffer.concat(pieces)}}`) as Record<string, CardPrices>)
          if (entry) yield entry
        }
      }
    }
    if (depth >= 2) pieces.push(chunk.subarray(start))
  }
  if (depth !== 0) throw new Error('Die Preisdatei von MTGJSON ist unvollständig.')
}

export function readEuroPrices(card: CardPrices): Record<Finish, DailyPrices> | null {
  const { currency, retail } = card.paper?.cardmarket ?? {}
  if (currency !== 'EUR' || !retail) return null
  const [nonfoil, foil, etched] = FINISHES.map((finish) => {
    const prices: DailyPrices = new Map()
    for (const [date, price] of Object.entries(retail[FINISH_NAME[finish]] ?? {})) {
      if (typeof price === 'number' && price >= 0 && /^\d{4}-\d\d-\d\d$/.test(date)) {
        prices.set(toDay(date), toCents(price) as number)
      }
    }
    return prices
  }) as [DailyPrices, DailyPrices, DailyPrices]
  return nonfoil.size || foil.size || etched.size ? { nonfoil, foil, etched } : null
}

/** Maps the MTGJSON uuid to the Scryfall id. The faces of a double-faced card share one Scryfall id. */
export async function readScryfallIds(file: Readable): Promise<Map<string, string>> {
  const ids = new Map<string, string>()
  let columns: { uuid: number; scryfallId: number } | null = null
  for await (const line of createInterface({ input: file, crlfDelay: Infinity })) {
    const cells = [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(([, cell = '']) => cell.replaceAll('"', ''))
    if (columns) {
      const [uuid, scryfallId] = [cells[columns.uuid], cells[columns.scryfallId]]
      if (uuid && scryfallId) ids.set(uuid, scryfallId)
      continue
    }
    columns = { uuid: cells.indexOf('uuid'), scryfallId: cells.indexOf('scryfallId') }
    if (columns.uuid < 0 || columns.scryfallId < 0) break
  }
  if (!ids.size) throw new Error('Die Kartenliste von MTGJSON hat ein unbekanntes Format.')
  return ids
}
