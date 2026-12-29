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

let current: Session | undefined
const listeners = new Set<() => void>()

/** Everything that was scanned on this device and is in no collection yet. It stays until it is added or discarded. */
export const useSession = () => useSyncExternalStore(subscribe, session)

function session(): Session {
  current ??= load()
  return current
}

export function updateSession(change: (session: Session) => Partial<Session>): Session {
  current = { ...session(), ...change(session()) }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    // Without storage the list only lasts until the page is reloaded.
  }
  tellAll()
  return session()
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
    return { rows: stopReading(rows), questions }
  } catch {
    return EMPTY
  }
}
