import type { Finish, Language } from '../../../shared/collections.ts'
import type { ScanCandidate, ScanPrinting, ScanResult } from '../../../shared/scan/api.ts'
import { contains, type Point, type Quad } from '../../../shared/scan/geometry.ts'
import type { Pixels } from '../../../shared/scan/hash.ts'
import { type LineStyle, lineStylesOf } from './vision/collectorLine.ts'
import { canBothBeCards, placeOf } from './vision/place.ts'
import { choosePrinting, guessPrinting, type PrintingChoice } from './vision/printing.ts'
import { createTracker, type Sighting, type TrackedCard } from './vision/tracker.ts'
import type { Look, View, Wanted } from './vision/vision.ts'

/** What the scanner needs from camera, server and text recognition. */
export type Senses = {
  /** Null when only changes are wanted and nothing has changed. */
  look(wanted: Wanted): Promise<Look | null>
  match(hashes: string[]): Promise<ScanResult>
  /** Cuts the small print out of the image of the last look. */
  cut(corners: Quad, style: LineStyle): Promise<Pixels>
  /** Takes a while on a phone, so the search goes on meanwhile. */
  read(line: Pixels): Promise<string>
}

export type FoundCard = {
  printing: ScanPrinting
  /** Every printing with this picture, the most likely ones first. */
  printings: ScanPrinting[]
  /** False when there are several and none of their numbers was read. */
  isCertain: boolean
  /** Only when it was read from the card. */
  language: Language | null
}

export type Question = { id: number; candidates: ScanCandidate[]; texts: string[] }

export type ScannerEvents = {
  /**
   * As soon as the card is recognised, before its small print is read. `answered` is the question that this card has
   * answered by itself, because a later image was clearer.
   */
  onCard(id: number, card: FoundCard, answered: Question | null): void
  /** Once for every card, with what its small print says. */
  onRead(id: number, card: FoundCard): void
  onQuestion(question: Question): void
  /** The person wants this card scanned again, so what was found does not count any more. */
  onForget(id: number): void
  /** Where the counted cards lie in the last image. */
  onSight(cards: Quad[]): void
}

const DOUBTFUL_IMAGES = 4
/** With a single printing the small print only tells the language. */
const [READING_ATTEMPTS, LANGUAGE_ATTEMPTS] = [6, 2]
/** While the cards lie still, only every sixth image is checked completely. */
const MAX_SKIPPED = 5
/** So often every place is searched before images are skipped, because a card is not always found at once. */
const NEEDED_SEARCHES = 3
/** A card that is missing in a single image keeps its outline, so it does not flicker. */
const SHOWN_FOR = 400
/** So long a card may be hidden until nobody waits for its small print any more. */
const READABLE_AGAIN = 1000

/** The edges of nearly every card fit better. Otherwise something else may lie there, so its picture has to fit better. */
const [GOOD_SCORE, CLOSE_DISTANCE] = [0.82, 30]

/** What the server says about one place in the image, the most similar card first. */
export type Recognition = Sighting & { confidence: ScanResult['confidence']; candidates: ScanCandidate[] }
/** `id` is what the events call the card. */
type Counted = Recognition & { id?: number }
type Reading = { id: number; card: TrackedCard<Counted>; attempts: number; isBusy: boolean; texts: string[] }
type Doubt = Recognition & { isAsked?: boolean; question?: Question }

export const createCardTracker = () => createTracker<Counted>()

let lastId = 0
const newId = () => {
  lastId = Math.max(lastId + 1, Date.now())
  return lastId
}

/** Pass the same tracker again after a break, so a card that still lies there is not reported twice. */
export function createScanner(senses: Senses, events: ScannerEvents, tracker = createCardTracker()) {
  const doubts = createTracker<Doubt>(DOUBTFUL_IMAGES)
  let readings: Reading[] = []
  let shown: Quad[] = []
  let skipped = 0
  /** How often every place was searched since the image has changed. */
  let searched = 0
  let lines = 0
  let lastLine: Promise<unknown> = Promise.resolve()
  let isStopped = false
  let lastStep = Number.POSITIVE_INFINITY
  let tapped: { at: Point | null } | null = null

  const cardsInView = (time: number) =>
    tracker.cards.filter(({ lastSeen, isCovered }) => !isCovered && time - lastSeen <= SHOWN_FOR)

  const show = (time: number) => {
    const visible = cardsInView(time).map(({ corners }) => corners)
    if (visible.length !== shown.length || visible.some((corners, index) => corners !== shown[index]))
      events.onSight(visible)
    shown = visible
  }

  /** Cuts the small print out at once, because the card may be gone soon, and reads it when its turn comes. */
  const read = async (candidates: ScanCandidate[], corners: Quad): Promise<{ texts: Promise<string[]> }> => {
    const texts: Promise<string>[] = []
    for (const style of stylesOf(candidates)) {
      const line = await senses.cut(corners, style)
      const text = lastLine.then(() => senses.read(line))
      lines++
      lastLine = text.finally(() => lines--)
      texts.push(text)
    }
    return { texts: Promise.all(texts) }
  }

  const finish = (reading: Reading) => {
    readings = readings.filter((other) => other !== reading)
    events.onRead(reading.id, decide(bestOf(reading.card), reading.texts))
  }

  const tryReading = async (reading: Reading) => {
    reading.attempts++
    reading.isBusy = true
    const best = bestOf(reading.card)
    const { texts } = await read([best], reading.card.corners)
    void texts.then((found) => {
      reading.isBusy = false
      reading.texts.push(...found)
      const maxAttempts = best.printings.length > 1 ? READING_ATTEMPTS : LANGUAGE_ATTEMPTS
      if (isStopped || reading.attempts >= maxAttempts || isIdentified(best, reading.texts)) finish(reading)
    })
  }

  const report = async (card: TrackedCard<Counted>) => {
    const doubt = doubts.cards.find(({ isAsked, candidates }) => isAsked && names(candidates, card.card))
    const reading = { id: newId(), card, attempts: 0, isBusy: false, texts: [] }
    card.id = reading.id
    readings.push(reading)
    events.onCard(reading.id, decide(bestOf(card), []), doubt?.question ?? null)
    if (doubt) Object.assign(doubt, { isAsked: false, question: undefined })
    await tryReading(reading)
  }

  const forget = (at: Point | null) => {
    skipped = MAX_SKIPPED
    searched = 0
    const inView = cardsInView(lastStep)
    const card = inView.findLast(({ corners }) => at && contains(corners, at)) ?? inView.at(-1)
    if (!card) return
    tracker.forget(card)
    if (card.id !== undefined) events.onForget(card.id)
  }

  const continueReading = async (time: number, isNextCardHere: boolean) => {
    const idle = readings.filter(({ isBusy }) => !isBusy)
    for (const reading of idle) {
      const hiddenFor = time - reading.card.lastSeen
      if (hiddenFor > READABLE_AGAIN || (hiddenFor > 0 && isNextCardHere)) finish(reading)
    }
    const [next] = idle.filter(({ card }) => card.lastSeen === time).sort((a, b) => a.attempts - b.attempts)
    if (next && lines === 0) await tryReading(next)
  }

  const ask = async (doubt: TrackedCard<Doubt>) => {
    if (doubts.cards.some(({ isAsked, candidates }) => isAsked && names(candidates, doubt.card))) return
    doubt.isAsked = true
    const { candidates, corners } = doubt
    const { texts } = await read(candidates, corners)
    void texts.then((found) => {
      if (!doubt.isAsked) return
      doubt.question = { id: newId(), candidates, texts: found }
      events.onQuestion(doubt.question)
    })
  }

  return {
    /** Call when the camera stops. What was cut out by then is still read. */
    stop(): void {
      isStopped = true
      for (const reading of readings) if (!reading.isBusy) finish(reading)
    },
    /** Counts the card at this point of the image once more, and without one there the latest card in view. */
    scanAgain(at: Point | null): void {
      tapped = { at }
    },
    /** Call again and again, `time` in milliseconds. */
    async step(time: number): Promise<void> {
      if (tapped) forget(tapped.at)
      tapped = null
      lastStep = time
      const isDone = tracker.isSettled && !readings.length && searched >= NEEDED_SEARCHES
      const look = await senses.look({
        known: tracker.known(time),
        again: [...tracker.unconfirmed, ...doubts.unconfirmed].map(({ corners }) => corners),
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
      const wasSure = ({ card }: Recognition) => tracker.unconfirmed.some((last) => last.card === card)
      const isSure = (sighting: Recognition) => sighting.confidence === 'sure' || wasSure(sighting)
      const unclear = recognized.filter((sighting) => !isSure(sighting) && isKnown(sighting))
      const seen = recognized.filter(isSure)
      const doubtful = recognized.filter((sighting) => !isSure(sighting) && !isKnown(sighting))
      /** While nothing moves, it is enough to look where the last card was. */
      const share = look.hasChanged ? look.share : 1
      const added = tracker.see({ seen, unclear, still: look.still, share }, time)
      show(time)
      for (const card of added) await report(card)
      for (const doubt of doubts.see({ seen: doubtful, share: look.share }, time)) await ask(doubt)
      await continueReading(time, added.length > 0)
    },
  }
}

const names = (candidates: ScanCandidate[], card: string) => candidates.some(({ oracleId }) => oracleId === card)

/** Asks the server about every place, and leaves out those without a similar card or with only a part of one. */
export async function recognize(found: View[][], match: Senses['match']): Promise<Recognition[]> {
  const results = await Promise.all(found.map((views) => match(views.map(({ hash }) => hash))))
  const sightings = results.flatMap(({ confidence, candidates }, place): Recognition[] => {
    const [best] = candidates
    const view = best && found[place]?.[best.hash]
    if (!view) return []
    const [fits, isClose] = [view.score >= GOOD_SCORE, best.distance <= CLOSE_DISTANCE]
    const isClear = fits && isClose && confidence === 'sure'
    return [{ ...view, card: best.oracleId, confidence: fits || isClose ? confidence : 'unsure', isClear, candidates }]
  })
  const cards: Recognition[] = []
  for (const sighting of sightings.sort((a, b) => bestOf(a).distance - bestOf(b).distance)) {
    const place = placeOf(sighting.corners)
    if (cards.every((card) => canBothBeCards(place, placeOf(card.corners)))) cards.push(sighting)
  }
  return cards
}

export const bestOf = ({ candidates }: Recognition) => candidates[0] as ScanCandidate

function stylesOf(candidates: ScanCandidate[]): LineStyle[] {
  const printings = candidates.flatMap((candidate) => candidate.printings)
  const alike = printings.filter(({ sameLook }) => sameLook)
  return lineStylesOf((alike.length ? alike : printings).map(({ releasedAt }) => releasedAt))
}

/** Number and set were read, or the same number twice. */
const isIdentified = ({ printings }: ScanCandidate, texts: string[]): boolean => {
  const choices = texts.flatMap((text) => choosePrinting(printings, text) ?? [])
  return choices.some(({ isCertain }) => isCertain) || countOf(choices, choices[0]) > 1
}

const countOf = (choices: Choice[], choice: Choice | undefined) =>
  choices.filter(({ printing }) => printing === choice?.printing).length

type Choice = PrintingChoice<ScanPrinting>

/** The printing that the small print names, otherwise the most likely one. */
export function decide({ printings }: ScanCandidate, texts: string[]): FoundCard {
  const choices = texts.flatMap((text) => choosePrinting(printings, text) ?? [])
  const choice =
    choices.find(({ isCertain }) => isCertain) ??
    choices.toSorted((a, b) => countOf(choices, b) - countOf(choices, a))[0]
  const printing = choice?.printing ?? guessPrinting(printings)
  const likely = [printing, ...(choice?.twins ?? [])]
  return {
    printing,
    printings: [...likely, ...printings.filter((other) => !likely.includes(other))],
    isCertain: printings.length === 1 || choice !== undefined,
    language: choice?.language ?? null,
  }
}

/** The same card earlier in this session and the wanted finish tell more than the release date. */
export function improveGuess(found: FoundCard, scannedIds: string[], finish: Finish): FoundCard {
  if (found.isCertain) return found
  const earlier = scannedIds.find((id) => found.printings.some((printing) => printing.id === id))
  const printing =
    found.printings.find(({ id }) => id === earlier) ??
    found.printings.find(({ sameLook, finishes }) => sameLook && finishes.includes(finish)) ??
    found.printing
  return { ...found, printing, printings: [printing, ...found.printings.filter((other) => other !== printing)] }
}
