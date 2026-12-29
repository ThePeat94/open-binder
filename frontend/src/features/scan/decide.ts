import type { Finish, Language } from '../../shared/collections.ts'
import type { ScanCandidate, ScanPrinting } from '../../shared/scan/api.ts'
import { choosePrinting, guessPrinting, type PrintingChoice } from './vision/printing.ts'

export type FoundCard = {
  printing: ScanPrinting
  /** Every printing with this picture, the most likely ones first. */
  printings: ScanPrinting[]
  /** False when there are several and none of their numbers was read. */
  isCertain: boolean
  /** Only when it was read from the card. */
  language: Language | null
}

/** Number and set were read, or the same number twice. */
export const isIdentified = ({ printings }: ScanCandidate, texts: string[]): boolean => {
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
