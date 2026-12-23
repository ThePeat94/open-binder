import type { Language } from '../../../../shared/collections.ts'

/** The codes on the card differ from the usual ones for some languages. */
const PRINTED_LANGUAGE: Record<string, Language> = {
  EN: 'en',
  DE: 'de',
  FR: 'fr',
  IT: 'it',
  ES: 'es',
  SP: 'es',
  PT: 'pt',
  JP: 'ja',
  KR: 'ko',
  RU: 'ru',
  CS: 'zhs',
  CT: 'zht',
}
const LOOKS_LIKE_DIGIT: Record<string, string> = {
  O: '0',
  Q: '0',
  D: '0',
  I: '1',
  L: '1',
  Z: '2',
  S: '5',
  G: '6',
  B: '8',
}

type Printing = { id: string; setCode: string; collectorNumber: string }

export type PrintingChoice<T extends Printing> = {
  printing: T
  /** Number and set were both read. With the number alone a single wrong digit could name another printing. */
  isCertain: boolean
  language: Language | null
  /** Promos and reprints that carry the very same line and differ only by a stamp or a small symbol. */
  twins: T[]
}

/** Finds the printing whose number and set are in the text, or null when the text fits none or several. */
export function choosePrinting<T extends Printing>(printings: T[], text: string): PrintingChoice<T> | null {
  const words = text
    .toUpperCase()
    .split(/[^A-Z0-9/]+/)
    .filter(Boolean)
  const numbers = new Set(
    words.map((word) => toDigits(word.split('/')[0] as string)).filter((number) => number !== null),
  )
  const rated = printings.map((printing) => {
    const hasNumber = numbers.has(printedNumber(printing))
    const setWord = words.findIndex((word) => isSameCode(word, printedSet(printing)))
    return { printing, hasNumber, setWord, score: (hasNumber ? 2 : 0) + (setWord >= 0 ? 1 : 0) }
  })
  const best = Math.max(0, ...rated.map(({ score }) => score))
  const matches = rated.filter(({ score }) => score === best)
  const regular = matches.filter(({ printing }) => isRegular(printing))
  const [match, ...others] = regular.length ? regular : matches
  if (!match?.hasNumber || others.length) return null
  return {
    printing: match.printing,
    isCertain: match.setWord >= 0,
    language: match.setWord >= 0 ? (PRINTED_LANGUAGE[words[match.setWord + 1] ?? ''] ?? null) : null,
    twins: matches.filter((other) => other !== match).map(({ printing }) => printing),
  }
}

/** For cards whose small print is unreadable. The server lists the newest printings first. */
export function guessPrinting<T extends Printing & { sameLook: boolean }>(printings: T[]): T {
  const alike = printings.filter(({ sameLook }) => sameLook)
  const likely = alike.length ? alike : printings
  return likely.find(isRegular) ?? (likely[0] as T)
}

/** Promos carry the number of the regular card, reprints on "The List" also its set: "12s" and "MM2-12". */
function printedNumber({ collectorNumber }: Printing): string {
  return String(Number(/(\d+)\D*$/.exec(collectorNumber)?.[1] ?? Number.NaN))
}

const isPromoSet = (setCode: string) => setCode.length === 4 && setCode.startsWith('p')
const isRegular = ({ setCode, collectorNumber }: Printing) => /^\d+$/.test(collectorNumber) && !isPromoSet(setCode)

function printedSet({ setCode, collectorNumber }: Printing): string {
  const original = /^([A-Z0-9]{3,})-\d/.exec(collectorNumber)?.[1]
  return original ?? (isPromoSet(setCode) ? setCode.slice(1) : setCode).toUpperCase()
}

/** Also reads "R0123" without the gap and "2341261", where the slash of "234/261" was taken for a 1. */
function toDigits(word: string): string | null {
  if (!/\d/.test(word)) return null
  const digits = [...word.replace(/^[CURMSLT](?=\d{3,4}$)/, '')]
    .map((letter) => LOOKS_LIKE_DIGIT[letter] ?? letter)
    .join('')
  const number = /^(\d{1,4})$|^(\d{3})1\d{3}$/.exec(digits)
  return number ? String(Number(number[1] ?? number[2])) : null
}

const isSameCode = (word: string, code: string) =>
  word === code || (word.length === code.length && lookalike(word) === lookalike(code))
const lookalike = (word: string) => [...word].map((letter) => LOOKS_LIKE_DIGIT[letter] ?? letter).join('')
