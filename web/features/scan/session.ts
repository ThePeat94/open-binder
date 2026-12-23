import { useSyncExternalStore } from 'react'
import type { Condition, Entry, Finish, Language } from '../../../shared/collections.ts'
import type { ScanPrinting } from '../../../shared/scan/api.ts'
import type { FoundCard, Question } from './scanner.ts'

export type ScannedCopy = {
  cardId: string
  collectionId: number
  finish: Finish
  language: Language
  condition: Condition
}
export type ScannedCard = Pick<
  ScanPrinting,
  'id' | 'name' | 'setCode' | 'setName' | 'collectorNumber' | 'releasedAt' | 'finishes'
>

export type Scan = {
  card: ScannedCard
  /** Every printing with this picture, in the order in which they are offered. */
  printings: ScannedCard[]
  /** False when the picture was recognised, but the printing had to be guessed. */
  isCertain: boolean
}

export type SessionRow = Scan & {
  copy: ScannedCopy
  price: number | null
  quantity: number
}

export type Session = {
  /** The latest card first. */
  rows: SessionRow[]
  questions: Question[]
}

const STORAGE_KEY = 'scan-session'
const EMPTY: Session = { rows: [], questions: [] }

const isSameCopy = (a: ScannedCopy, b: ScannedCopy) =>
  a.cardId === b.cardId &&
  a.collectionId === b.collectionId &&
  a.finish === b.finish &&
  a.language === b.language &&
  a.condition === b.condition

const detailsOf = ({ cardId, collectionId, finish, language, condition, price }: Entry) => ({
  copy: { cardId, collectionId, finish, language, condition },
  price,
})

export function toScan({ printing, printings, isCertain }: FoundCard): Scan {
  const toCard = ({ id, name, setCode, setName, collectorNumber, releasedAt, finishes }: ScanPrinting) => ({
    id,
    name,
    setCode,
    setName,
    collectorNumber,
    releasedAt,
    finishes,
  })
  return { card: toCard(printing), printings: printings.map(toCard), isCertain }
}

export function withCopy(
  rows: SessionRow[],
  { card, printings, isCertain }: Scan,
  entry: Entry,
  count = 1,
): SessionRow[] {
  const details = detailsOf(entry)
  const before = rows.find((row) => isSameCopy(row.copy, details.copy))
  const quantity = (before?.quantity ?? 0) + count
  return [{ ...details, card, printings, quantity, isCertain }, ...rows.filter((row) => row !== before)]
}

export function withoutCopy(rows: SessionRow[], copy: ScannedCopy, count = 1): SessionRow[] {
  return rows.flatMap((row) => {
    if (!isSameCopy(row.copy, copy)) return [row]
    return row.quantity > count ? [{ ...row, quantity: row.quantity - count }] : []
  })
}

/** Leaves copies in the list that were scanned in the meantime. */
export const withoutRows = (rows: SessionRow[], gone: SessionRow[]): SessionRow[] =>
  gone.reduce((rest, { copy, quantity }) => withoutCopy(rest, copy, quantity), rows)

export const withRows = (rows: SessionRow[], returned: SessionRow[]): SessionRow[] => {
  const together = returned.map((row) => {
    const scannedSince = rows.find(({ copy }) => isSameCopy(copy, row.copy))
    return scannedSince ? { ...row, quantity: row.quantity + scannedSince.quantity } : row
  })
  return [...rows.filter(({ copy }) => !returned.some((row) => isSameCopy(row.copy, copy))), ...together]
}

/** `entry` is where `count` copies of the row are now, because the person chose `card` as their printing. */
export function withPrinting(
  rows: SessionRow[],
  copy: ScannedCopy,
  card: ScannedCard,
  entry: Entry,
  count: number,
): SessionRow[] {
  const details = detailsOf(entry)
  const before = rows.find((row) => isSameCopy(row.copy, details.copy))
  return rows.flatMap((row) => {
    if (row === before) return []
    if (!isSameCopy(row.copy, copy)) return [row]
    const changed = { ...row, ...details, card, isCertain: true, quantity: count + (before?.quantity ?? 0) }
    return [changed, ...withoutCopy([row], copy, count)]
  })
}

export const withCertainty = (rows: SessionRow[], copy: ScannedCopy): SessionRow[] =>
  rows.map((row) => (isSameCopy(row.copy, copy) ? { ...row, isCertain: true } : row))

export function totalsOf(rows: SessionRow[]): { cards: number; value: number } {
  return {
    cards: rows.reduce((sum, { quantity }) => sum + quantity, 0),
    value: rows.reduce((sum, { quantity, price }) => sum + quantity * (price ?? 0), 0),
  }
}

let current = load()
const listeners = new Set<() => void>()

/** Everything scanned since the browser tab was opened and not yet added to a collection. */
export const useSession = () => useSyncExternalStore(subscribe, () => current)

export function updateSession(change: (session: Session) => Partial<Session>): void {
  current = { ...current, ...change(current) }
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    // Without storage the list only lasts until the page is reloaded.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function load(): Session {
  try {
    const { rows = [], questions = [] } = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Session>
    // Rows from before an update of the app have no printings.
    return { rows: rows.map((row) => ({ ...row, printings: row.printings ?? [] })), questions }
  } catch {
    return EMPTY
  }
}
