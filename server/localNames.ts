import type { DatabaseSync } from 'node:sqlite'
import { setTimeout } from 'node:timers/promises'
import type { Language } from '../shared/collections.ts'
import { describeError, HEADERS } from './download.ts'
import { UserError } from './errors.ts'
import type { ScryfallCard } from './scryfall.ts'

const API = 'https://api.scryfall.com'
/** Scryfall asks for breaks between requests, and for longer ones after a search. In milliseconds. */
const [PAUSE, PAUSE_AFTER_SEARCH] = [100, 500]
const TIMEOUT = 10_000
/** Scryfall may add a missing name later. */
const DAYS_UNTIL_RETRY = 30

export type LocalNames = {
  /** The name that is printed on the card in this language, or null when Scryfall does not know it. */
  find(cardId: string, language: Language): Promise<string | null>
}

type Card = { oracle_id: string; set_code: string; collector_number: string }

/** The daily file of Scryfall only has English cards, so every other name is asked for once and then kept. */
export function createLocalNames(db: DatabaseSync, fetchImpl: typeof fetch = fetch, pauseFactor = 1): LocalNames {
  const running = new Map<string, Promise<string | null>>()
  let last: Promise<unknown> = Promise.resolve()

  async function ask<T>(path: string, pause: number): Promise<T | null> {
    const response = await fetchImpl(`${API}${path}`, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT) })
    await setTimeout(pause * pauseFactor)
    if (response.status === 404) return null
    if (!response.ok) throw new UserError({ id: 'serviceStatus', service: 'Scryfall', status: response.status }, 502)
    return (await response.json()) as T
  }

  async function load(card: Card, language: Language): Promise<string | null> {
    const number = encodeURIComponent(card.collector_number)
    const same = await ask<ScryfallCard>(`/cards/${card.set_code}/${number}/${language}`, PAUSE)
    const name = same && printedNameOf(same)
    if (name) return name
    const query = new URLSearchParams({ q: `oracleid:${card.oracle_id} lang:${language}`, unique: 'prints' })
    const others = await ask<{ data: ScryfallCard[] }>(`/cards/search?${query}`, PAUSE_AFTER_SEARCH)
    return others?.data.map(printedNameOf).find((other) => other !== null) ?? null
  }

  async function loadAndKeep(cardId: string, language: Language): Promise<string | null> {
    const card = db.prepare('SELECT oracle_id, set_code, collector_number FROM cards WHERE id = ?').get(cardId)
    if (!card) throw new UserError({ id: 'unknownCard' }, 404)
    const turn = last.then(() => load(card as Card, language))
    last = turn.catch(() => {})
    try {
      const name = await turn
      db.prepare(
        "INSERT OR REPLACE INTO local_names (card_id, language, name, checked_at) VALUES (?, ?, ?, datetime('now'))",
      ).run(cardId, language, name)
      return name
    } catch (cause) {
      throw cause instanceof UserError ? cause : new UserError(describeError('Scryfall', cause), 502)
    }
  }

  return {
    async find(cardId, language) {
      if (language === 'en') return null
      const known = db
        .prepare(
          `SELECT name FROM local_names WHERE card_id = ? AND language = ?
           AND (name IS NOT NULL OR checked_at > datetime('now', '-${DAYS_UNTIL_RETRY} days'))`,
        )
        .get(cardId, language) as { name: string | null } | undefined
      if (known) return known.name
      const key = `${cardId} ${language}`
      const search = running.get(key) ?? loadAndKeep(cardId, language).finally(() => running.delete(key))
      running.set(key, search)
      return search
    },
  }
}

function printedNameOf({ printed_name, card_faces = [] }: ScryfallCard): string | null {
  if (printed_name) return printed_name
  if (!card_faces.some((face) => face.printed_name)) return null
  return card_faces.map((face) => face.printed_name ?? face.name).join(' // ')
}
