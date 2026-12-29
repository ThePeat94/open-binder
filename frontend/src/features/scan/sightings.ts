import type { ScanCandidate, ScanResult } from '../../shared/scan/api.ts'
import type { Senses } from './senses.ts'
import { canBothBeCards, placeOf } from './vision/place.ts'
import type { Sighting } from './vision/tracker.ts'
import type { Crop } from './vision/vision.ts'

/** The edges of nearly every card fit better. Otherwise something else may lie there, so its picture has to fit better. */
const [GOOD_SCORE, CLOSE_DISTANCE] = [0.82, 30]

/** What the server says about one place in the image, the most similar card first. */
export type Recognition = Sighting & { confidence: ScanResult['confidence']; candidates: ScanCandidate[] }

/** Asks the server about every place, and leaves out those without a similar card or with only a part of one. */
export async function recognize(found: Crop[][], match: Senses['match']): Promise<Recognition[]> {
  const results = await Promise.all(found.map((crops) => match(crops.map(({ hash }) => hash))))
  const sightings = results.flatMap(({ confidence, candidates }, place): Recognition[] => {
    const [best] = candidates
    const crop = best && found[place]?.[best.hash]
    if (!crop) return []
    const [fits, isClose] = [crop.score >= GOOD_SCORE, best.distance <= CLOSE_DISTANCE]
    const isClear = fits && isClose && confidence === 'sure'
    return [{ ...crop, card: best.oracleId, confidence: fits || isClose ? confidence : 'unsure', isClear, candidates }]
  })
  const cards: Recognition[] = []
  for (const sighting of sightings.sort((a, b) => bestOf(a).distance - bestOf(b).distance)) {
    const place = placeOf(sighting.corners)
    if (cards.every((card) => canBothBeCards(place, placeOf(card.corners)))) cards.push(sighting)
  }
  return cards
}

/** `unconfirmed` are the cards of the last image that need a second one, which may be less sure about them. */
export function sortSightings(
  sightings: Recognition[],
  counted: readonly Sighting[],
  unconfirmed: readonly Sighting[],
): { sure: Recognition[]; unclear: Recognition[]; doubtful: Recognition[] } {
  const isAmong = (cards: readonly Sighting[], { card }: Sighting) => cards.some((other) => other.card === card)
  const sure = sightings.filter((one) => one.confidence === 'sure' || isAmong(unconfirmed, one))
  const others = sightings.filter((one) => !sure.includes(one))
  return {
    sure,
    /** Enough to know that a counted card is still there. */
    unclear: others.filter((one) => isAmong(counted, one)),
    doubtful: others.filter((one) => !isAmong(counted, one)),
  }
}

export const bestOf = ({ candidates }: Recognition) => candidates[0] as ScanCandidate
