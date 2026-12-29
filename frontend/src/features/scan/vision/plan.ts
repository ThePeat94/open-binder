import { canBothBeCards, isSamePlace, type Place } from './place.ts'

/** Looking at more places would take too long on a phone. The next images show the others. */
const PLACES_PER_IMAGE = 2
/** The search for edges is sometimes only lucky at another size, mostly with crooked cards. */
const SIZES = [1, 1.05, 0.95]

/** `share` is the part of all places that is searched with this image, without those that are only second thoughts. */
export type Plan = { places: Place[]; share: number }

/** Spreads the search over several images, so that every place gets its turn. */
export function createPlan() {
  let turn = 0
  let images = 0
  const resized = ({ x, y, width }: Place, attempt: number): Place => ({
    x,
    y,
    width: width * (SIZES[attempt % SIZES.length] as number),
  })

  /**
   * `places` are all that look like a card, the most likely ones first. Those that overlap with a card in `still` need
   * no search. Those in `first` come before all others.
   */
  return (places: Place[], still: Place[], first: Place[]): Plan => {
    const isOpen = (place: Place) => still.every((card) => canBothBeCards(place, card))
    const likely: Place[] = []
    const unlikely: Place[] = []
    for (const place of places.filter(isOpen)) {
      const isLikely = likely.every((better) => canBothBeCards(place, better))
      ;(isLikely ? likely : unlikely).push(place)
    }

    const chosen = first
      .filter((place, index) => isOpen(place) && !first.slice(0, index).some((other) => isSamePlace(place, other)))
      .slice(0, PLACES_PER_IMAGE)
      .map((place) => resized(place, images))
    images++
    const count = likely.length ? Math.max(1, PLACES_PER_IMAGE - chosen.length) : 0
    let searched = 0
    for (let slot = 0; slot < count; slot++) {
      const isSecondThought = turn % 2 === 1 && unlikely.length > 0
      const group = isSecondThought ? unlikely : likely
      const position = unlikely.length ? Math.floor(turn / 2) : turn
      chosen.push(resized(group[position % group.length] as Place, Math.floor(position / group.length)))
      if (!isSecondThought) searched++
      turn++
    }
    return { places: chosen, share: likely.length ? Math.min(1, searched / likely.length) : 1 }
  }
}
