import { notifications } from '@mantine/notifications'
import { useSyncExternalStore } from 'react'
import type { Collection } from '../../shared/collections.ts'
import { t } from './messages.ts'
import { type SessionRow, stopReading, totalsOf } from './rows.ts'
import type { Question } from './scanner.ts'

/** Cards on their way into a collection. Nobody changes them until the server has answered. */
export type Pile = {
  /** The server counts it once, no matter how often the pile is sent. */
  id: string
  to: Pick<Collection, 'id' | 'name' | 'binderSheets'>
  rows: SessionRow[]
  /** The pile was added, and now its cards are on their way back into the list. */
  isUndone?: boolean
}

type Session = {
  /** The latest card first. */
  rows: SessionRow[]
  questions: Question[]
  piles: Pile[]
}

const LIST_KEY = 'scanned-cards'
/** Beside the list, because an older version of the app that is still open would throw them away. */
const PILES_KEY = 'scanned-piles'
const EMPTY: Session = { rows: [], questions: [], piles: [] }
/** The numbers of the rows follow the clock. Nobody reads the small print of those from before any more. */
const startedAt = Date.now()
/** Is stored behind the list, so that a full list can still become a pile. */
const RESERVE = ' '.repeat(1000)
/** Long enough for somebody who looks at the cards. */
const NO_SPACE_VISIBLE_MS = 15_000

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
 * Windows change the list one after the other, and each begins with what the one before has stored. When there is no
 * space for the change, the list stays as it was, the person is told, and the answer is null.
 */
export const updateSession = (
  change: (session: Session) => Partial<Session>,
  { mayUseReserve = false } = {},
): Promise<Session | null> =>
  navigator.locks.request(LIST_KEY, () => {
    const before = load() ?? session()
    const next = { ...before, ...change(before) }
    const isSmall = mayUseReserve || sizeOf(next) <= sizeOf(before)
    if (!store(next, RESERVE) && !(isSmall && store(next))) {
      notifications.show({ id: 'no space', color: 'red', message: t.noSpace, autoClose: NO_SPACE_VISIBLE_MS })
      return null
    }
    current = next
    tellAll()
    return next
  })

/** How many cards are in no collection yet, as far as this device knows. */
export const countScanned = ({ rows, piles }: Pick<Session, 'rows' | 'piles'>) =>
  totalsOf([...rows, ...piles.flatMap((pile) => pile.rows)]).cards

/** Without storage, the list lasts until the page is closed. */
export const hasStorage = () => storage() !== null

function storage(): Storage | null {
  try {
    return localStorage
  } catch {
    return null
  }
}

const sizeOf = (session: Session) => JSON.stringify(session).length

/** Stores all or nothing. */
function store({ rows, questions, piles }: Session, reserve = ''): boolean {
  const stored = storage()
  if (!stored) return true
  const write = (key: string, text: string) => {
    try {
      stored.setItem(key, text)
      return true
    } catch {
      return false
    }
  }
  const toText = (key: string, text: string) => {
    const before = stored.getItem(key) ?? ''
    return { key, text, before, growth: text.length - before.length }
  }
  const texts = [
    toText(LIST_KEY, JSON.stringify({ rows, questions }) + reserve),
    toText(PILES_KEY, JSON.stringify(piles)),
  ] as const
  // Cards move from one text to the other, and a full storage has no space for both.
  const [first, second] = texts[0].growth < texts[1].growth ? texts : [texts[1], texts[0]]
  if (!write(first.key, first.text)) return false
  if (write(second.key, second.text)) return true
  write(first.key, first.before)
  return false
}

function tellAll(): void {
  for (const listener of listeners) listener()
}

/** Another window of the app has changed the list. */
function onStorage({ key }: StorageEvent): void {
  if (key !== LIST_KEY && key !== PILES_KEY) return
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
  const { rows = [], questions = [] } = parse<Partial<Session>>(stored.getItem(LIST_KEY)) ?? {}
  return { rows: stopReading(rows, startedAt), questions, piles: parse<Pile[]>(stored.getItem(PILES_KEY)) ?? [] }
}

function parse<Stored>(text: string | null): Stored | null {
  try {
    return text && JSON.parse(text)
  } catch {
    return null
  }
}
