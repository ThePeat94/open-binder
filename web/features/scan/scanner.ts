import type { Finish, Language } from '../../../shared/collections.ts'
import type { ScanCandidate, ScanPrinting, ScanResult } from '../../../shared/scan/api.ts'
import type { Quad } from '../../../shared/scan/geometry.ts'
import { type LineStyle, lineStylesOf } from './vision/collectorLine.ts'
import { canBothBeCards, placeOf } from './vision/place.ts'
import { choosePrinting, guessPrinting } from './vision/printing.ts'
import { createTracker, type Sighting, type TrackedCard } from './vision/tracker.ts'
import type { Look, View, Wanted } from './vision/vision.ts'

/** What the scanner needs from camera, server and text recognition. */
export type Senses = {
  /** Null when only changes are wanted and nothing has changed. */
  look(wanted: Wanted): Promise<Look | null>
  match(hashes: string[]): Promise<ScanResult>
  /** Reads the small print in the image of the last look. */
  read(corners: Quad, style: LineStyle): Promise<string>
}

export type FoundCard = {
  printing: ScanPrinting
  /** Every printing with this picture, the most likely ones first. */
  printings: ScanPrinting[]
  isCertain: boolean
  /** At least the number was read, so the printing is more than a guess. */
  isRead: boolean
  /** Only when it was read from the card. */
  language: Language | null
}

export type Question = { id: number; candidates: ScanCandidate[]; texts: string[] }

type Events = {
  /** `answered` is the question that this card has answered by itself, because a later image was clearer. */
  onCard(card: FoundCard, answered: Question | null): void
  onQuestion(question: Question): void
  /** Where the counted cards lie in the last image. */
  onSight(cards: Quad[]): void
}

const DOUBTFUL_IMAGES = 4
const READING_ATTEMPTS = 3
const READING_TIME = 2500
/** While the cards lie still, only every sixth image is checked completely. */
const MAX_SKIPPED = 5
/** So often every place is searched before images are skipped, because a card is not always found at once. */
const NEEDED_SEARCHES = 3
/** A card that is missing in a single image keeps its outline, so it does not flicker. */
const SHOWN_FOR = 400

/** The edges of nearly every card fit better. Otherwise something else may lie there, so its picture has to fit better. */
const [GOOD_SCORE, CLOSE_DISTANCE] = [0.82, 30]

/** What the server says about one place in the image, the most similar card first. */
export type Recognition = Sighting & { confidence: ScanResult['confidence']; candidates: ScanCandidate[] }
type Reading = { card: TrackedCard<Recognition>; since: number; attempts: number; texts: string[] }
type Doubt = Recognition & { question?: Question }

export const createCardTracker = () => createTracker<Recognition>()

/** Pass the same tracker again after a break, so a card that still lies there is not reported twice. */
export function createScanner(senses: Senses, events: Events, tracker = createCardTracker()) {
  const doubts = createTracker<Doubt>(DOUBTFUL_IMAGES)
  let readings: Reading[] = []
  let shown: Quad[] = []
  let skipped = 0
  /** How often every place was searched since the image has changed. */
  let searched = 0

  const show = (time: number) => {
    const visible = tracker.cards.filter(({ lastSeen }) => time - lastSeen <= SHOWN_FOR).map(({ corners }) => corners)
    if (visible.length !== shown.length || visible.some((corners, index) => corners !== shown[index]))
      events.onSight(visible)
    shown = visible
  }

  const finish = (done = readings) => {
    readings = readings.filter((reading) => !done.includes(reading))
    for (const { card, texts } of done) {
      const doubt = doubts.cards.find(({ question }) =>
        question?.candidates.some(({ oracleId }) => oracleId === card.card),
      )
      events.onCard(decide(bestOf(card), texts), doubt?.question ?? null)
      if (doubt) doubt.question = undefined
    }
  }

  const continueReading = async (time: number) => {
    for (const reading of readings) {
      if (reading.card.lastSeen !== time) continue
      reading.texts.push(...(await readTexts(senses.read, [bestOf(reading.card)], reading.card.corners)))
      reading.attempts++
    }
    finish(
      readings.filter(({ card, since, attempts, texts }) => {
        const best = bestOf(card)
        const maxAttempts = best.printings.length > 1 ? READING_ATTEMPTS : 1
        return attempts >= maxAttempts || time - since > READING_TIME || decide(best, texts).isCertain
      }),
    )
  }

  const ask = async (doubt: TrackedCard<Doubt>) => {
    const isAsked = doubts.cards.some(({ question }) =>
      question?.candidates.some(({ oracleId }) => oracleId === doubt.card),
    )
    if (isAsked) return
    const { candidates, corners } = doubt
    doubt.question = {
      id: Date.now() + doubts.cards.indexOf(doubt),
      candidates,
      texts: await readTexts(senses.read, candidates, corners),
    }
    events.onQuestion(doubt.question)
  }

  return {
    /** Reports the last cards even if their small print is not read yet. Call when the camera stops. */
    finish: () => finish(),
    /** Call again and again, `time` in milliseconds. */
    async step(time: number): Promise<void> {
      const isDone = tracker.isSettled && !readings.length && searched >= NEEDED_SEARCHES
      const look = await senses.look({
        known: tracker.known(time),
        again: [...tracker.unconfirmed, ...doubts.unconfirmed],
        onlyChanges: isDone && skipped < MAX_SKIPPED,
      })
      if (!look) {
        skipped++
        tracker.stay(time)
        return
      }
      skipped = 0
      searched = look.share + (look.hasChanged ? 0 : searched)

      const recognized = await recognize(look.found, senses.match)
      const isKnown = ({ card }: Recognition) => tracker.cards.some((known) => known.card === card)
      const isSure = ({ confidence }: Recognition) => confidence === 'sure'
      const unclear = recognized.filter((sighting) => !isSure(sighting) && isKnown(sighting))
      const seen = recognized.filter(isSure)
      const doubtful = recognized.filter((sighting) => !isSure(sighting) && !isKnown(sighting))
      /** While nothing moves, it is enough to look where the last card was. */
      const share = look.hasChanged ? look.share : 1
      const added = tracker.see({ seen, unclear, still: look.still, share }, time)
      if (added.length) finish(readings.filter(({ card }) => card.lastSeen !== time))
      readings.push(...added.map((card) => ({ card, since: time, attempts: 0, texts: [] })))
      show(time)

      for (const doubt of doubts.see({ seen: doubtful, share: look.share }, time)) await ask(doubt)
      await continueReading(time)
    },
  }
}

/** Asks the server about every place, and leaves out those without a similar card or with only a part of one. */
export async function recognize(found: View[][], match: Senses['match']): Promise<Recognition[]> {
  const results = await Promise.all(found.map((views) => match(views.map(({ hash }) => hash))))
  const sightings = results.flatMap(({ confidence, candidates }, place): Recognition[] => {
    const [best] = candidates
    const view = best && found[place]?.[best.hash]
    if (!view) return []
    const isDoubtful = view.score < GOOD_SCORE && best.distance > CLOSE_DISTANCE
    return [{ ...view, card: best.oracleId, confidence: isDoubtful ? 'unsure' : confidence, candidates }]
  })
  const cards: Recognition[] = []
  for (const sighting of sightings.sort((a, b) => bestOf(a).distance - bestOf(b).distance)) {
    const place = placeOf(sighting.corners)
    if (cards.every((card) => canBothBeCards(place, placeOf(card.corners)))) cards.push(sighting)
  }
  return cards
}

export const bestOf = ({ candidates }: Recognition) => candidates[0] as ScanCandidate

export async function readTexts(read: Senses['read'], candidates: ScanCandidate[], corners: Quad): Promise<string[]> {
  const printings = candidates.flatMap((candidate) => candidate.printings)
  const alike = printings.filter(({ sameLook }) => sameLook)
  const texts: string[] = []
  for (const style of lineStylesOf((alike.length ? alike : printings).map(({ releasedAt }) => releasedAt))) {
    texts.push(await read(corners, style))
  }
  return texts
}

/** The printing that the small print names, otherwise the most likely one. */
export function decide({ printings }: ScanCandidate, texts: string[]): FoundCard {
  const choices = texts.flatMap((text) => choosePrinting(printings, text) ?? [])
  const choice = choices.find(({ isCertain }) => isCertain) ?? choices[0]
  const printing = choice?.printing ?? guessPrinting(printings)
  const likely = [printing, ...(choice?.twins ?? [])]
  return {
    printing,
    printings: [...likely, ...printings.filter((other) => !likely.includes(other))],
    isCertain: printings.length === 1 || (choice?.isCertain ?? false),
    isRead: choice !== undefined,
    language: choice?.language ?? null,
  }
}

/** The same card earlier in this session and the wanted finish tell more than the release date. */
export function improveGuess(found: FoundCard, scannedIds: string[], finish: Finish): FoundCard {
  if (found.isCertain || found.isRead) return found
  const earlier = scannedIds.find((id) => found.printings.some((printing) => printing.id === id))
  const printing =
    found.printings.find(({ id }) => id === earlier) ??
    found.printings.find(({ sameLook, finishes }) => sameLook && finishes.includes(finish)) ??
    found.printing
  return { ...found, printing, printings: [printing, ...found.printings.filter((other) => other !== printing)] }
}
