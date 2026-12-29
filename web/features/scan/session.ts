import { useSyncExternalStore } from 'react'
import type { ScanPrinting } from '../../../shared/scan/api.ts'
import { type CopyKind, pickFinish } from '../card/useAddDefaults.ts'
import type { FoundCard, Question } from './scanner.ts'

export type ScannedCard = Pick<
  ScanPrinting,
  | 'id'
  | 'name'
  | 'flavorName'
  | 'thumb'
  | 'setCode'
  | 'setName'
  | 'collectorNumber'
  | 'releasedAt'
  | 'finishes'
  | 'prices'
>

/** Equal copies of one card. */
export type SessionRow = CopyKind & {
  id: number
  card: ScannedCard
  /** Every printing with this picture, in the order in which they are offered. */
  printings: ScannedCard[]
  /** False when the picture was recognised, but the printing had to be guessed. */
  isCertain: boolean
  /** Its small print is being read, so the printing can still change. Such a row stands alone. */
  isReading: boolean
  quantity: number
}

export type Session = {
  /** The latest card first. */
  rows: SessionRow[]
  questions: Question[]
}

const STORAGE_KEY = 'scanned-cards'
const EMPTY: Session = { rows: [], questions: [] }

let lastId = Date.now()
const newId = () => {
  lastId = Math.max(lastId + 1, Date.now())
  return lastId
}

const isEqual = (a: SessionRow, b: SessionRow) =>
  !a.isReading &&
  !b.isReading &&
  a.card.id === b.card.id &&
  a.finish === b.finish &&
  a.language === b.language &&
  a.condition === b.condition

/** Which printing it is, and so its price, shows in a moment. */
export const isPrintingOpen = ({ isReading, isCertain }: SessionRow) => isReading && !isCertain

export const priceOf = ({ card, finish }: SessionRow): number | null => card.prices[finish]

/** One copy, in the wanted finish if the printing exists in it. */
export function toRow(
  { printing, printings, isCertain, language }: FoundCard,
  kind: CopyKind,
  { id = newId(), isReading = false } = {},
): SessionRow {
  const toCard = ({
    id,
    name,
    flavorName,
    thumb,
    setCode,
    setName,
    collectorNumber,
    releasedAt,
    finishes,
    prices,
  }: ScanPrinting): ScannedCard => ({
    id,
    name,
    flavorName,
    thumb,
    setCode,
    setName,
    collectorNumber,
    releasedAt,
    finishes,
    prices,
  })
  return {
    id,
    card: toCard(printing),
    printings: printings.map(toCard),
    isCertain,
    isReading,
    finish: pickFinish(printing.finishes, kind.finish),
    language: language ?? kind.language,
    condition: kind.condition,
    quantity: 1,
  }
}

export function withRow(rows: SessionRow[], row: SessionRow): SessionRow[] {
  const equal = rows.find((other) => isEqual(other, row))
  if (!equal) return [row, ...rows]
  return [{ ...row, id: equal.id, quantity: equal.quantity + row.quantity }, ...rows.filter((other) => other !== equal)]
}

/** The small print of the row with the same number was read. Without such a row the person has taken it out by now. */
export function withReadRow(rows: SessionRow[], read: SessionRow): SessionRow[] {
  const row = rows.find(({ id, isReading }) => isReading && id === read.id)
  if (!row) return rows
  const equal = rows.find((other) => isEqual(other, read))
  const together = {
    ...read,
    id: equal?.id ?? row.id,
    isCertain: read.isCertain && (equal?.isCertain ?? true),
    quantity: row.quantity + (equal?.quantity ?? 0),
  }
  const place = rows.findIndex((other) => other === row || other === equal)
  return rows.flatMap((other, index) =>
    index === place ? [together] : other === row || other === equal ? [] : [other],
  )
}

/** Nobody waits for their small print any more. */
export const settled = (rows: SessionRow[]): SessionRow[] =>
  rows.reduce((all, row) => withReadRow(all, { ...row, isReading: false }), rows)

export const withQuantity = (rows: SessionRow[], id: number, quantity: number): SessionRow[] =>
  rows.map((row) => (row.id === id ? { ...row, quantity } : row)).filter((row) => row.quantity > 0)

/** Leaves copies in the list that were scanned in the meantime. */
export const withoutRows = (rows: SessionRow[], gone: SessionRow[]): SessionRow[] =>
  rows.flatMap((row) => {
    const quantity = row.quantity - (gone.find(({ id }) => id === row.id)?.quantity ?? 0)
    return quantity > 0 ? [{ ...row, quantity }] : []
  })

export function withRows(rows: SessionRow[], returned: SessionRow[]): SessionRow[] {
  const together = returned.map((row) => {
    const scannedSince = rows.find((other) => isEqual(other, row))
    return scannedSince ? { ...row, quantity: row.quantity + scannedSince.quantity } : row
  })
  return [...rows.filter((row) => !returned.some((other) => isEqual(other, row))), ...together]
}

/** `count` copies of the row are the printing that the person chose, the others stay as they are. */
export function withPrinting(rows: SessionRow[], id: number, card: ScannedCard, count: number): SessionRow[] {
  const row = rows.find((other) => other.id === id)
  if (!row) return rows
  const chosen = {
    ...row,
    card,
    finish: pickFinish(card.finishes, row.finish),
    isCertain: true,
    isReading: false,
    quantity: count,
  }
  if (isEqual(chosen, row))
    return rows.map((other) => (other === row ? { ...row, isCertain: true, isReading: false } : other))
  const equal = rows.find((other) => isEqual(other, chosen))
  const left = row.quantity - count
  const changed = { ...chosen, id: equal?.id ?? newId(), quantity: count + (equal?.quantity ?? 0) }
  return rows.flatMap((other) => {
    if (other === equal) return []
    return other === row ? [changed, ...(left > 0 ? [{ ...row, quantity: left }] : [])] : [other]
  })
}

export function totalsOf(rows: SessionRow[]): { cards: number; value: number } {
  return {
    cards: rows.reduce((sum, { quantity }) => sum + quantity, 0),
    value: rows.reduce((sum, row) => sum + row.quantity * (priceOf(row) ?? 0), 0),
  }
}

let current: Session | undefined
const listeners = new Set<() => void>()

/** Everything that was scanned on this device and is in no collection yet. It stays until it is added or discarded. */
export const useSession = () => useSyncExternalStore(subscribe, session)

function session(): Session {
  current ??= load()
  return current
}

export function updateSession(change: (session: Session) => Partial<Session>): void {
  current = { ...session(), ...change(session()) }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    // Without storage the list only lasts until the page is reloaded.
  }
  tellAll()
}

function tellAll(): void {
  for (const listener of listeners) listener()
}

/** Another window of the app has changed the list. */
function onStorage({ key }: StorageEvent): void {
  if (key !== STORAGE_KEY) return
  current = undefined
  tellAll()
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', onStorage)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('storage', onStorage)
  }
}

function load(): Session {
  try {
    const { rows = [], questions = [] } = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Session>
    return { rows: settled(rows), questions }
  } catch {
    return EMPTY
  }
}
