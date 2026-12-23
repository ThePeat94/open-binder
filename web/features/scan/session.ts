import { useSyncExternalStore } from 'react'
import type { Condition, Entry, Finish, Language } from '../../../shared/collections.ts'
import type { ScanPrinting } from '../../../shared/scan/api.ts'
import type { Question } from './scanner.ts'

export type ScannedCopy = {
  cardId: string
  collectionId: number
  finish: Finish
  language: Language
  condition: Condition
}
export type ScannedCard = Pick<ScanPrinting, 'id' | 'name' | 'setCode' | 'collectorNumber' | 'image'>

export type SessionRow = {
  copy: ScannedCopy
  card: ScannedCard
  collectionName: string
  price: number | null
  quantity: number
  /** False when the picture was recognised, but the printing had to be guessed. */
  isCertain: boolean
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

export function withCopy(
  rows: SessionRow[],
  card: ScannedCard,
  entry: Entry,
  isCertain: boolean,
  count = 1,
): SessionRow[] {
  const { cardId, collectionId, finish, language, condition, collectionName, price } = entry
  const copy = { cardId, collectionId, finish, language, condition }
  const before = rows.find((row) => isSameCopy(row.copy, copy))
  const quantity = (before?.quantity ?? 0) + count
  return [{ copy, card, collectionName, price, quantity, isCertain }, ...rows.filter((row) => row !== before)]
}

export function withoutCopy(rows: SessionRow[], copy: ScannedCopy, count = 1): SessionRow[] {
  return rows.flatMap((row) => {
    if (!isSameCopy(row.copy, copy)) return [row]
    return row.quantity > count ? [{ ...row, quantity: row.quantity - count }] : []
  })
}

export function totalsOf(rows: SessionRow[]): { cards: number; value: number } {
  return {
    cards: rows.reduce((sum, { quantity }) => sum + quantity, 0),
    value: rows.reduce((sum, { quantity, price }) => sum + quantity * (price ?? 0), 0),
  }
}

let current = load()
const listeners = new Set<() => void>()

/** Everything scanned since the browser tab was opened. */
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
    return { ...EMPTY, ...(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Session>) }
  } catch {
    return EMPTY
  }
}
