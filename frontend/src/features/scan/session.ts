import { useSyncExternalStore } from 'react'
import { type SessionRow, stopReading } from './rows.ts'
import type { Question } from './scanner.ts'

type Session = {
  /** The latest card first. */
  rows: SessionRow[]
  questions: Question[]
}

const STORAGE_KEY = 'scanned-cards'
const EMPTY: Session = { rows: [], questions: [] }
/** The numbers of the rows follow the clock. Nobody reads the small print of those from before any more. */
const startedAt = Date.now()

/** What is shown. Another window may have stored something newer. */
let current: Session | undefined
const listeners = new Set<() => void>()

/** Everything that was scanned on this device and is in no collection yet. It stays until it is added or discarded. */
export const useSession = () => useSyncExternalStore(subscribe, session)

function session(): Session {
  current ??= load() ?? EMPTY
  return current
}

/**
 * Windows change the list one after the other, and each begins with what the one before has stored. Answers null when
 * there is no space for the change. Then the list stays as it was.
 */
export const updateSession = (change: (session: Session) => Partial<Session>): Promise<Session | null> =>
  navigator.locks.request(STORAGE_KEY, () => {
    const before = load() ?? session()
    const next = { ...before, ...change(before) }
    if (!store(next)) return null
    current = next
    tellAll()
    return next
  })

/** Without storage, the list lasts until the page is closed. */
export const hasStorage = () => storage() !== null

function storage(): Storage | null {
  try {
    return localStorage
  } catch {
    return null
  }
}

function store(next: Session): boolean {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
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

/** Null without storage. */
function load(): Session | null {
  const stored = storage()
  if (!stored) return null
  try {
    const { rows = [], questions = [] } = JSON.parse(stored.getItem(STORAGE_KEY) ?? '{}') as Partial<Session>
    return { rows: stopReading(rows, startedAt), questions }
  } catch {
    return EMPTY
  }
}
