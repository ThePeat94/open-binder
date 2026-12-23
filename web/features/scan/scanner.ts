import type { Finish, Language } from '../../../shared/collections.ts'
import type { ScanCandidate, ScanPrinting, ScanResult } from '../../../shared/scan/api.ts'
import { type LineStyle, lineStylesOf } from './vision/collectorLine.ts'
import { choosePrinting, guessPrinting } from './vision/printing.ts'
import { createTracker } from './vision/tracker.ts'

/** What the scanner needs from camera, server and text recognition. */
export type Senses = {
  /**
   * Hashes of the current image, or null when only changes are wanted and nothing has changed.
   * `misses` grows with every image without a result: time to look at a slightly different part.
   */
  look(onlyChanges: boolean, misses: number): Promise<string[] | null>
  match(hashes: string[]): Promise<ScanResult>
  /** Reads the small print in the image of the last look. */
  read(view: number, style: LineStyle): Promise<string>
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
  onSight(name: string | null): void
}

const DOUBTFUL_IMAGES = 4
const READING_ATTEMPTS = 3
const READING_TIME = 2500
/** While a card lies still, only every sixth image is checked completely. */
const MAX_SKIPPED = 5

type Reading = { candidate: ScanCandidate; since: number; attempts: number; texts: string[] }

/** Pass the same `sure` tracker again after a break, so a card that still lies there is not reported twice. */
export function createScanner(senses: Senses, events: Events, sure = createTracker()) {
  const doubts = createTracker(DOUBTFUL_IMAGES)
  let reading: Reading | null = null
  let question: Question | null = null
  let sight: string | null = null
  let isInView = false
  let skipped = 0
  let misses = 0

  const setSight = (name: string | null) => {
    if (name !== sight) events.onSight(name)
    sight = name
  }

  const finish = () => {
    if (!reading) return
    const { candidate, texts } = reading
    reading = null
    const isAnswer = question?.candidates.some(({ oracleId }) => oracleId === candidate.oracleId)
    events.onCard(decide(candidate, texts), isAnswer ? question : null)
    if (isAnswer) question = null
  }

  const continueReading = async (candidate: ScanCandidate | null, time: number) => {
    if (!reading) return
    const maxAttempts = reading.candidate.printings.length > 1 ? READING_ATTEMPTS : 1
    if (candidate?.oracleId === reading.candidate.oracleId) {
      reading.texts.push(...(await readTexts(senses.read, [candidate], candidate.hash)))
      reading.attempts++
    }
    const isDone = reading.attempts >= maxAttempts || time - reading.since > READING_TIME
    if (isDone || decide(reading.candidate, reading.texts).isCertain) finish()
  }

  return {
    /** Reports the last card even if its small print is not read yet. Call when the camera stops. */
    finish,
    /** Call again and again, `time` in milliseconds. */
    async step(time: number): Promise<void> {
      const maySkip = isInView && !reading && skipped < MAX_SKIPPED
      const hashes = await senses.look(maySkip, misses)
      if (hashes === null) {
        skipped++
        sure.see(sure.current, time)
        return
      }
      skipped = 0
      const result = hashes.length ? await senses.match(hashes) : null
      const best = result?.candidates[0] ?? null
      if (!best) misses++
      const isKnown = best !== null && best.oracleId === sure.current
      const seen = result?.confidence === 'sure' || isKnown ? best : null
      const isNew = sure.see(seen?.oracleId ?? null, time)
      if (isNew && seen) {
        finish()
        reading = { candidate: seen, since: time, attempts: 0, texts: [] }
      }
      isInView = seen !== null && seen.oracleId === sure.current
      if (isInView && seen) setSight(seen.name)
      else if (sure.current === null) setSight(null)

      const isDoubtful = doubts.see(result?.confidence === 'unsure' && !isKnown ? (best?.oracleId ?? null) : null, time)
      if (doubts.current === null) question = null
      const isAsked = question?.candidates.some(({ oracleId }) => oracleId === best?.oracleId)
      if (isDoubtful && result && best && !isAsked) {
        const texts = await readTexts(senses.read, result.candidates, best.hash)
        question = { id: Date.now(), candidates: result.candidates, texts }
        events.onQuestion(question)
      }
      await continueReading(seen, time)
    },
  }
}

export type Scanner = ReturnType<typeof createScanner>

/** The small print as text, once for every place where these cards may have it. */
export async function readTexts(read: Senses['read'], candidates: ScanCandidate[], view: number): Promise<string[]> {
  const printings = candidates.flatMap((candidate) => candidate.printings)
  const alike = printings.filter(({ sameLook }) => sameLook)
  const texts: string[] = []
  for (const style of lineStylesOf((alike.length ? alike : printings).map(({ releasedAt }) => releasedAt))) {
    texts.push(await read(view, style))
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
