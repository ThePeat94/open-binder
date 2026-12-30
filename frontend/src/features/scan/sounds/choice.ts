import { isPrintingOpen, priceOf, type SessionRow } from '../rows.ts'

/** What a card has to be worth in euros for each sound, the best one first. */
export const VALUE_SOUNDS = [
  { from: 20, sound: 'best' },
  { from: 5, sound: 'better' },
  { from: 1, sound: 'good' },
] as const

export type ValueSound = (typeof VALUE_SOUNDS)[number]['sound']
export type Ringing = { sound: ValueSound; since: number }

/** The bars on the screen show so many cards. Nobody would find an earlier one that a sound is about. */
const CARDS_IN_SIGHT = 3
/** In seconds. By then the last strike of every sound was heard. */
const UNDISTURBED = 0.5

/** Null when the card is worth little, and for a guessed printing, because a false alarm is worse than none. */
export function valueSoundOf(row: SessionRow): ValueSound | null {
  const price = row.isCertain ? priceOf(row) : null
  if (price === null) return null
  return VALUE_SOUNDS.find(({ from }) => price >= from)?.sound ?? null
}

/** `rows` are those from before the small print of the card was read. Later cards may have come meanwhile. */
export function valueSoundAfterReading(rows: SessionRow[], read: SessionRow): ValueSound | null {
  const row = rows.slice(0, CARDS_IN_SIGHT).find(({ id }) => id === read.id)
  return row && isPrintingOpen(row) ? valueSoundOf(read) : null
}

/** Only one of these sounds rings at a time, and one that has just begun is only cut off by a better one. */
export function mayRing(sound: ValueSound, ringing: Ringing | null, now: number): boolean {
  if (!ringing || now - ringing.since >= UNDISTURBED) return true
  return rankOf(sound) < rankOf(ringing.sound)
}

const rankOf = (sound: ValueSound) => VALUE_SOUNDS.findIndex((range) => range.sound === sound)
