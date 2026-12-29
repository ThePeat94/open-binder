import type { Quad } from '../../../../shared/scan/geometry.ts'
import { distance, isSamePlace, type Place, placeOf } from './place.ts'
import type { KnownCard } from './vision.ts'

/** `searches` is how often a card has to be missing, because a single blurred image must not be enough. */
type Absence = { time: number; searches: number }
/** So long a card has to be gone before the same card in the same place counts as the next copy. */
const NEXT_COPY: Absence = { time: 700, searches: 3 }
/** So long a card may be hidden or on its way to another place. */
const FORGOTTEN: Absence = { time: 5000, searches: 6 }
/** Bits of the hash that noise and light change at most. Moved by one hundredth of its width, a card changes about 30. */
const [SAME_CARD, SAME_COPY] = [45, 18]

export type Sighting = {
  card: string
  corners: Quad
  hash: string
  /** So clear that one image is enough to count it. */
  isClear?: boolean
}
export type TrackedCard<Seen extends Sighting = Sighting> = Seen & {
  lastSeen: number
  /** Another card was counted in the same place since. */
  isCovered: boolean
}

type Sightings<Seen> = {
  /** At most one for every place. */
  seen: Seen[]
  /** Too unclear to count a card, but enough to know that it is still there. */
  unclear?: Seen[]
  /** For each of the `known` cards the hash that it has now if it still lies in its place. */
  still?: (string | null)[]
  /** The part of the places searched where a missing card could be. */
  share?: number
}
type Entry<Seen extends Sighting> = TrackedCard<Seen> & {
  /** How often every place was searched without finding it. */
  missed: number
  /** The hash comes from the same small version of the image as those that it is compared with. */
  isExact: boolean
}
type Unconfirmed<Seen> = { seen: Seen; images: number }

export type Tracker<Seen extends Sighting = Sighting> = ReturnType<typeof createTracker<Seen>>

/**
 * Counts every card once as long as it can be seen, also when there are several. When a card turns up in another place,
 * it was moved, unless a copy still lies in the old place. In the place that it just left, it is the next copy.
 */
export function createTracker<Seen extends Sighting>(neededImages = 2) {
  let counted: Entry<Seen>[] = []
  let unconfirmed: Unconfirmed<Seen>[] = []

  const isGone = ({ missed, lastSeen }: Entry<Seen>, now: number, { time, searches }: Absence) =>
    missed >= searches && now - lastSeen > time

  /** Whether the card would still be this copy if it were seen in the given place. */
  const wouldBe = (entry: Entry<Seen>, place: Place, time: number) => {
    if (!isSamePlace(placeOf(entry.corners), place)) return !isGone(entry, time, FORGOTTEN)
    const isLatest = entry === counted.at(-1)
    return !entry.isCovered && !isGone(entry, time, isLatest ? NEXT_COPY : FORGOTTEN)
  }

  /** Marks the counted cards that are in this image and returns the sightings that are none of them. */
  const recognize = ({ seen, unclear = [], still = [], share = 1 }: Sightings<Seen>, time: number): Seen[] => {
    const missing = new Set(counted)
    const confirm = (entry: Entry<Seen>, change: Partial<Entry<Seen>>) => {
      Object.assign(entry, change, { lastSeen: time, missed: 0, isCovered: false })
      missing.delete(entry)
    }
    const isCounted = ({ card, corners, hash }: Seen) => {
      const place = placeOf(corners)
      const away = (entry: Entry<Seen>) => distance(placeOf(entry.corners), place)
      const copies = counted.filter((entry) => entry.card === card)
      if (copies.some((entry) => !missing.has(entry) && isHere(entry, corners))) return true
      const [closest] = copies
        .filter((entry) => missing.has(entry) && wouldBe(entry, place, time))
        .sort((a, b) => away(a) - away(b))
      if (closest) confirm(closest, { corners, hash, isExact: false } as Partial<Entry<Seen>>)
      return closest !== undefined
    }

    counted.forEach((entry, index) => {
      const hash = still[index]
      if (hash) confirm(entry, { isExact: true, hash: entry.isExact ? entry.hash : hash } as Partial<Entry<Seen>>)
    })
    const unknown = seen.filter((sighting) => !isCounted(sighting))
    unclear.forEach(isCounted)
    for (const entry of missing) entry.missed += share
    return unknown
  }

  const count = (sighting: Seen, time: number): Entry<Seen> => {
    const { card, corners } = sighting
    counted = counted.filter((entry) => entry.card !== card || !isHere(entry, corners))
    for (const entry of counted) entry.isCovered ||= isHere(entry, corners)
    const added = { ...sighting, lastSeen: time, missed: 0, isExact: false, isCovered: false }
    counted.push(added)
    return added
  }

  return {
    /** Call for every camera image. Returns the cards that count from now on. */
    see(sightings: Sightings<Seen>, time: number): TrackedCard<Seen>[] {
      const unknown = recognize(sightings, time)
      counted = counted.filter((entry) => !isGone(entry, time, FORGOTTEN))
      const before = unconfirmed
      unconfirmed = []
      for (const sighting of unknown) {
        const index = before.findIndex(({ seen }) => seen.card === sighting.card)
        const [last] = index < 0 ? [] : before.splice(index, 1)
        unconfirmed.push({ seen: sighting, images: 1 + (last?.images ?? 0) })
      }
      const isConfirmed = ({ seen, images }: Unconfirmed<Seen>) => seen.isClear || images >= neededImages
      const confirmed = unconfirmed.filter(isConfirmed)
      unconfirmed = unconfirmed.filter((sighting) => !isConfirmed(sighting))
      return confirmed.map(({ seen }) => count(seen, time))
    },
    /** Call instead when the camera image has not changed. */
    stay(time: number): void {
      for (const entry of counted) if (entry.missed === 0) entry.lastSeen = time
    },
    /** The card counts again as soon as it is seen. */
    forget(card: TrackedCard<Seen>): void {
      counted = counted.filter((entry) => entry !== card)
    },
    /** What to compare the next image with, the latest card last. */
    known: (time: number): KnownCard[] =>
      counted.map((entry) => {
        const { corners, hash } = entry
        return { corners, hash, maxChange: wouldBe(entry, placeOf(corners), time) ? SAME_CARD : SAME_COPY }
      }),
    /** There are cards in view, and looking again would not change anything about those that are gone. */
    get isSettled(): boolean {
      return (
        counted.some(({ missed }) => missed === 0) &&
        counted.every(({ missed }) => missed === 0 || missed >= FORGOTTEN.searches)
      )
    },
    get cards(): readonly TrackedCard<Seen>[] {
      return counted
    },
    /** Seen, but not in enough images yet. */
    get unconfirmed(): readonly Seen[] {
      return unconfirmed.map(({ seen }) => seen)
    },
  }
}

const isHere = ({ corners }: Sighting, here: Quad) => isSamePlace(placeOf(corners), placeOf(here))
