import { useSyncExternalStore } from 'react'
import { type Finish, LANGUAGES, type Language } from '../../../shared/collections.ts'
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
> & {
  /** In the language of the copy. Only for showing it, never stored. */
  localName?: string
}

/** What the person can set for every card. */
export type OwnKind = Pick<CopyKind, 'finish' | 'language'>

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
  /** What the person has set in the meantime. It counts more than what the small print says. */
  chosen?: Partial<OwnKind>
  quantity: number
  /** What the scanner calls the copies that it found, the latest last. */
  scans?: number[]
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

const scansOf = (...rows: (SessionRow | undefined)[]) => rows.flatMap((row) => row?.scans ?? [])

const isEqual = (a: SessionRow, b: SessionRow) =>
  !a.isReading &&
  !b.isReading &&
  a.card.id === b.card.id &&
  a.finish === b.finish &&
  a.language === b.language &&
  a.condition === b.condition

/** Which printing it is, and so its price, shows in a moment. */
export const isPrintingOpen = ({ isReading, isCertain }: SessionRow) => isReading && !isCertain

/** Until the number is read, any of the printings is possible. */
export const finishesOf = (row: SessionRow): Finish[] =>
  isPrintingOpen(row) ? row.printings.flatMap(({ finishes }) => finishes) : row.card.finishes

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
    scans: isReading ? [id] : [],
  }
}

export function withRow(rows: SessionRow[], row: SessionRow): SessionRow[] {
  const equal = rows.find((other) => isEqual(other, row))
  if (!equal) return [row, ...rows]
  const together = { ...row, id: equal.id, quantity: equal.quantity + row.quantity, scans: scansOf(equal, row) }
  return [together, ...rows.filter((other) => other !== equal)]
}

/** The small print of the row with the same number was read. Without such a row the person has taken it out by now. */
export function withReadRow(rows: SessionRow[], read: SessionRow): SessionRow[] {
  const row = rows.find(({ id, isReading }) => isReading && id === read.id)
  if (!row) return rows
  const equal = rows.find((other) => isEqual(other, read))
  const together = {
    ...read,
    isCertain: read.isCertain && (equal?.isCertain ?? true),
    quantity: row.quantity + (equal?.quantity ?? 0),
    scans: scansOf(equal, row),
  }
  const place = rows.findIndex((other) => other === row || other === equal)
  return rows.flatMap((other, index) =>
    index === place ? [together] : other === row || other === equal ? [] : [other],
  )
}

/** Nobody waits for their small print any more. */
export const settled = (rows: SessionRow[]): SessionRow[] =>
  rows.reduce((all, row) => withReadRow(all, { ...row, isReading: false, chosen: undefined }), rows)

export const withQuantity = (rows: SessionRow[], id: number, quantity: number): SessionRow[] =>
  rows
    .map((row) => (row.id === id ? { ...row, quantity, scans: scansOf(row).slice(0, quantity) } : row))
    .filter((row) => row.quantity > 0)

/** The copy that the scanner found under this number goes, wherever it is by now. */
export const withoutScan = (rows: SessionRow[], scan: number): SessionRow[] =>
  rows.flatMap((row) => {
    if (!row.scans?.includes(scan)) return [row]
    if (row.quantity === 1) return []
    return [{ ...row, quantity: row.quantity - 1, scans: row.scans.filter((other) => other !== scan) }]
  })

/** Leaves copies in the list that were scanned in the meantime. */
export const withoutRows = (rows: SessionRow[], gone: SessionRow[]): SessionRow[] =>
  rows.flatMap((row) => {
    const quantity = row.quantity - (gone.find(({ id }) => id === row.id)?.quantity ?? 0)
    return quantity > 0 ? [{ ...row, quantity, scans: scansOf(row).slice(-quantity) }] : []
  })

export function withRows(rows: SessionRow[], returned: SessionRow[]): SessionRow[] {
  const together = returned.map((row) => {
    const scannedSince = rows.find((other) => isEqual(other, row))
    if (!scannedSince) return row
    return { ...row, quantity: row.quantity + scannedSince.quantity, scans: scansOf(row, scannedSince) }
  })
  return [...rows.filter((row) => !returned.some((other) => isEqual(other, row))), ...together]
}

/** `count` copies of the row are the printing that the person chose, the others stay as they are. */
export function withPrinting(rows: SessionRow[], id: number, card: ScannedCard, count: number): SessionRow[] {
  return withChange(rows, id, count, ({ finish }) => ({
    card,
    finish: pickFinish(card.finishes, finish),
    isCertain: true,
    isReading: false,
    chosen: undefined,
  }))
}

/** The same for language and finish. A finish in which the card does not exist changes nothing. */
export function withKind(rows: SessionRow[], id: number, wanted: Partial<OwnKind>, count: number): SessionRow[] {
  return withChange(rows, id, count, (row) => {
    const { finish = row.finish, language = row.language } = wanted
    const kind = { finish: finishesOf(row).includes(finish) ? finish : row.finish, language }
    return { ...kind, ...(row.isReading && { chosen: { ...row.chosen, ...wanted } }) }
  })
}

/** Changed copies keep the number of the row. While the small print is read, all copies are changed together. */
function withChange(
  rows: SessionRow[],
  id: number,
  count: number,
  changeOf: (row: SessionRow) => Partial<SessionRow>,
): SessionRow[] {
  const row = rows.find((other) => other.id === id)
  if (!row) return rows
  const change = changeOf(row)
  const changed = { ...row, ...change }
  if (isEqual(changed, row)) return rows.map((other) => (other === row ? changed : other))
  const equal = rows.find((other) => isEqual(other, changed))
  const left = row.isReading ? 0 : Math.max(0, row.quantity - count)
  const scans = scansOf(row)
  const firstChanged = Math.max(0, scans.length - (row.quantity - left))
  const together = {
    ...changed,
    isCertain: change.isCertain ?? (row.isCertain && (equal?.isCertain ?? true)),
    quantity: row.quantity - left + (equal?.quantity ?? 0),
    scans: [...scansOf(equal), ...scans.slice(firstChanged)],
  }
  return rows.flatMap((other) => {
    if (other === equal) return []
    if (other !== row) return [other]
    return left > 0
      ? [together, { ...row, id: newId(), quantity: left, scans: scans.slice(0, firstChanged) }]
      : [together]
  })
}

/** Somebody who taps so soon after the last card has shown up, in milliseconds, still means the card before. */
const ALREADY_TAPPING = 300

/** Every new card moves the others up by one place. */
export function rowMeant(rows: SessionRow[], tapped: SessionRow, sinceLastCard: number): SessionRow {
  if (sinceLastCard > ALREADY_TAPPING) return tapped
  return rows[rows.findIndex(({ id }) => id === tapped.id) + 1] ?? tapped
}

/** The languages that are only one tap away: the one of this card, the `usual` ones, and those of the other cards. */
export function quickLanguages(rows: SessionRow[], row: SessionRow, usual: Language[], count: number): Language[] {
  const likely = [...new Set([row.language, ...usual, ...rows.map(({ language }) => language)])].slice(0, count)
  return LANGUAGES.filter((candidate) => likely.includes(candidate))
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
