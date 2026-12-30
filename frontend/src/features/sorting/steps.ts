import type { Binder } from '../../shared/collections.ts'
import { describePage, findPlaces, type Place } from '../binder/places.ts'
import { isBetter, pickBest } from '../binder/pockets.ts'
import type { ListedEntry } from '../collections/groups.ts'

/** What to do with new copies of one card. */
export type Step = {
  /** The new copy, and for the bulk all equal ones. It belongs to only one step. */
  entry: ListedEntry
  /** How many cards the user has in the hand for this. */
  cards: number
  /** Nothing for the bulk. */
  place?: Place
  /** The copy that comes out of the pocket and goes into the bulk. */
  replaced?: ListedEntry
  /** How many of the cards do not fit into the pocket and go into the bulk. */
  spare: number
  /** Everything that is in its place after this step. */
  entries: ListedEntry[]
}

export type Stop = {
  /** For example "Sheet 5 back". */
  name: string
  /** The set, the color or whatever else the cards on this page have in common. */
  group?: string
  steps: [Step, ...Step[]]
}

/** The way through the binder from the first page to the last, and before that what does not get into it at all. */
export function planSorting(binder: Binder): { bulk: Step[]; stops: Stop[] } {
  const places = findPlaces(binder)
  const steps = [...Map.groupBy(binder.entries, ({ cardId }) => cardId).values()].flatMap((copies) =>
    copies.some(({ toSort }) => toSort > 0) ? (binder.eachCopy ? eachIntoPockets : bestIntoPocket)(copies, places) : [],
  )
  const byPage = Map.groupBy(steps, ({ place }) => place?.page ?? 0)
  const bulk = byPage.get(0) ?? []
  byPage.delete(0)
  const stops = [...byPage.entries()]
    .sort(([one], [other]) => one - other)
    .map(([, onPage]) => {
      const steps = onPage.toSorted((one, other) => (one.place?.pocket ?? 0) - (other.place?.pocket ?? 0))
      const [{ place, entry }] = steps as Stop['steps']
      const isShared = steps.every((step) => step.entry.group === entry.group)
      return {
        name: place ? describePage(place) : '',
        ...(isShared && binder.order[0]?.by === 'set' && { group: entry.card.setName }),
        steps: steps as Stop['steps'],
      }
    })
  return { bulk, stops }
}

type Places = ReturnType<typeof findPlaces>
const inHand = (copies: ListedEntry[]) => copies.filter(({ toSort }) => toSort > 0)

function bestIntoPocket(copies: ListedEntry[], places: Places): Step[] {
  const fresh = inHand(copies)
  const best = pickBest(copies)
  const before = pickBest(copies.filter(({ quantity, toSort }) => quantity > toSort))
  if (!best || (before && !isBetter(best, before))) {
    return fresh.map((entry) => ({ entry, cards: entry.toSort, spare: 0, entries: [entry] }))
  }
  const cards = fresh.reduce((sum, { toSort }) => sum + toSort, 0)
  const [place] = places.get(best.id) ?? []
  const step = { entry: best, cards, spare: cards - 1, entries: fresh }
  return [{ ...step, ...(place && { place }), ...(before && { replaced: before }) }]
}

const eachIntoPockets = (copies: ListedEntry[], places: Places): Step[] =>
  inHand(copies).map((entry) => {
    const place = places.get(entry.id)?.[entry.quantity - entry.toSort]
    return { entry, cards: entry.toSort, spare: 0, entries: [entry], ...(place && { place }) }
  })

export type Shift = { cards: number; entry: ListedEntry; from: Place; to: Place }

/** The cards that are in the binder already and get another pocket, because the new ones need room before them. */
export function findShift(binder: Binder): Shift | undefined {
  const old = binder.entries.flatMap((entry) => {
    const quantity = entry.quantity - entry.toSort
    return quantity > 0 ? [{ ...entry, quantity, toSort: 0 }] : []
  })
  const [before, after] = [firstPlaces({ ...binder, entries: old }), firstPlaces(binder)]
  const moved = [...before.values()].flatMap(({ entry, place }) => {
    const to = after.get(entry.cardId)?.place
    return to && (to.page !== place.page || to.pocket !== place.pocket) ? [{ entry, from: place, to }] : []
  })
  const [first] = moved.sort((one, other) => one.from.page - other.from.page || one.from.pocket - other.from.pocket)
  return first && { ...first, cards: moved.length }
}

/** By the card, because another copy of it can be in the pocket now. */
function firstPlaces(binder: Binder) {
  const places = findPlaces(binder)
  const first = new Map<string, { entry: ListedEntry; place: Place }>()
  for (const entry of binder.entries) {
    const [place] = places.get(entry.id) ?? []
    if (place && !first.has(entry.cardId)) first.set(entry.cardId, { entry, place })
  }
  return first
}
