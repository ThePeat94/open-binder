import { type Finish, LANGUAGES, type Language } from '../../shared/collections.ts'
import type { ScanPrinting } from '../../shared/scan/api.ts'
import { type CopyKind, pickFinish } from '../card/useAddDefaults.ts'
import type { FoundCard } from './decide.ts'
import { newId } from './newId.ts'

/** Only what the list shows, because every row is stored on the device. */
const SHOWN = [
  'id',
  'name',
  'flavorName',
  'thumb',
  'setCode',
  'setName',
  'collectorNumber',
  'releasedAt',
  'finishes',
  'prices',
] as const

export type ScannedCard = Pick<ScanPrinting, (typeof SHOWN)[number]> & {
  /** In the language of the copy. Only for showing it, never stored. */
  localName?: string
}

/** What the person can set for every card. */
export type OwnKind = Pick<CopyKind, 'finish' | 'language'>

/** Equal copies of one card. */
export type SessionRow = CopyKind & {
  id: number
  card: ScannedCard
  /** Every printing with this picture, in the order in which they are offered. */
  printings: ScannedCard[]
  /** False when the picture was recognised, but the printing had to be guessed. */
  isCertain: boolean
  /** Its small print is being read, so the printing can still change. Such a row stands alone. */
  isReading: boolean
  /** What the person has set in the meantime. It counts more than what the small print says. */
  chosen?: Partial<OwnKind>
  quantity: number
  /** What the scanner calls the copies that it found, the latest last. */
  scans?: number[]
}

type Copies = Pick<SessionRow, 'quantity' | 'scans'>

/** What is the same whenever equal copies come together. Who gives the ID and the certainty depends on the reason. */
const join = (earlier: Copies | undefined, later: Copies | undefined): Copies => ({
  quantity: (earlier?.quantity ?? 0) + (later?.quantity ?? 0),
  scans: [...(earlier?.scans ?? []), ...(later?.scans ?? [])],
})

const isEqual = (a: SessionRow, b: SessionRow) =>
  !a.isReading &&
  !b.isReading &&
  a.card.id === b.card.id &&
  a.finish === b.finish &&
  a.language === b.language &&
  a.condition === b.condition

/** Which printing it is, and so its price, shows in a moment. */
export const isPrintingOpen = ({ isReading, isCertain }: SessionRow) => isReading && !isCertain

/** Until the number is read, any of the printings is possible. */
export const finishesOf = (row: SessionRow): Finish[] =>
  isPrintingOpen(row) ? row.printings.flatMap(({ finishes }) => finishes) : row.card.finishes

export const priceOf = ({ card, finish }: SessionRow): number | null => card.prices[finish]

const toCard = (printing: ScanPrinting) => Object.fromEntries(SHOWN.map((key) => [key, printing[key]])) as ScannedCard

/** One copy, in the wanted finish if the printing exists in it. */
export function toRow(
  { printing, printings, isCertain, language }: FoundCard,
  kind: CopyKind,
  { id = newId(), isReading = false } = {},
): SessionRow {
  return {
    id,
    card: toCard(printing),
    printings: printings.map(toCard),
    isCertain,
    isReading,
    finish: pickFinish(printing.finishes, kind.finish),
    language: language ?? kind.language,
    condition: kind.condition,
    quantity: 1,
    scans: isReading ? [id] : [],
  }
}

export function addScan(rows: SessionRow[], row: SessionRow): SessionRow[] {
  const equal = rows.find((other) => isEqual(other, row))
  if (!equal) return [row, ...rows]
  return [{ ...row, id: equal.id, ...join(equal, row) }, ...rows.filter((other) => other !== equal)]
}

/** The small print of the row with the same number was read. Without such a row the person has taken it out by now. */
export function finishReading(rows: SessionRow[], read: SessionRow): SessionRow[] {
  const row = rows.find(({ id, isReading }) => isReading && id === read.id)
  if (!row) return rows
  const equal = rows.find((other) => isEqual(other, read))
  const together = { ...read, isCertain: read.isCertain && (equal?.isCertain ?? true), ...join(equal, row) }
  const place = rows.findIndex((other) => other === row || other === equal)
  return rows.flatMap((other, index) =>
    index === place ? [together] : other === row || other === equal ? [] : [other],
  )
}

/** Nobody waits for their small print any more. With `before`, only for that of the cards from before this time. */
export const stopReading = (rows: SessionRow[], before = Number.POSITIVE_INFINITY): SessionRow[] =>
  rows
    .filter(({ id }) => id < before)
    .reduce((all, row) => finishReading(all, { ...row, isReading: false, chosen: undefined }), rows)

/** `more` can be negative. The list may have changed since the person has seen the number of copies. */
export const addToQuantity = (rows: SessionRow[], id: number, more: number): SessionRow[] =>
  rows
    .map((row) => {
      if (row.id !== id) return row
      const quantity = Math.max(0, row.quantity + more)
      return { ...row, quantity, scans: row.scans?.slice(0, quantity) }
    })
    .filter((row) => row.quantity > 0)

/** The copy that the scanner found under this number goes, wherever it is by now. */
export const forgetScan = (rows: SessionRow[], scan: number): SessionRow[] =>
  rows.flatMap((row) => {
    if (!row.scans?.includes(scan)) return [row]
    if (row.quantity === 1) return []
    return [{ ...row, quantity: row.quantity - 1, scans: row.scans.filter((other) => other !== scan) }]
  })

/** Leaves copies in the list that were scanned in the meantime. */
export const removeRows = (rows: SessionRow[], gone: SessionRow[]): SessionRow[] =>
  rows.flatMap((row) => {
    const quantity = row.quantity - (gone.find(({ id }) => id === row.id)?.quantity ?? 0)
    return quantity > 0 ? [{ ...row, quantity, scans: row.scans?.slice(-quantity) }] : []
  })

export function putBackRows(rows: SessionRow[], returned: SessionRow[]): SessionRow[] {
  const together = returned.map((row) => {
    const scannedSince = rows.find((other) => isEqual(other, row))
    return { ...row, ...join(row, scannedSince) }
  })
  return [...rows.filter((row) => !returned.some((other) => isEqual(other, row))), ...together]
}

/** `count` copies of the row are the printing that the person chose, the others stay as they are. */
export function setPrinting(rows: SessionRow[], id: number, card: ScannedCard, count: number): SessionRow[] {
  return changeCopies(rows, id, count, ({ finish }) => ({
    card,
    finish: pickFinish(card.finishes, finish),
    isCertain: true,
    isReading: false,
    chosen: undefined,
  }))
}

/** The same for language and finish. A finish in which the card does not exist changes nothing. */
export function setKind(rows: SessionRow[], id: number, wanted: Partial<OwnKind>, count: number): SessionRow[] {
  return changeCopies(rows, id, count, (row) => {
    const { finish = row.finish, language = row.language } = wanted
    const kind = { finish: finishesOf(row).includes(finish) ? finish : row.finish, language }
    return { ...kind, ...(row.isReading && { chosen: { ...row.chosen, ...wanted } }) }
  })
}

/** Changed copies keep the number of the row. While the small print is read, all copies are changed together. */
function changeCopies(
  rows: SessionRow[],
  id: number,
  count: number,
  changeOf: (row: SessionRow) => Partial<SessionRow>,
): SessionRow[] {
  const row = rows.find((other) => other.id === id)
  if (!row) return rows
  const change = changeOf(row)
  const changed = { ...row, ...change }
  if (isEqual(changed, row)) return rows.map((other) => (other === row ? changed : other))
  const equal = rows.find((other) => isEqual(other, changed))
  const left = row.isReading ? 0 : Math.max(0, row.quantity - count)
  const { scans = [] } = row
  const firstChanged = Math.max(0, scans.length - (row.quantity - left))
  const together = {
    ...changed,
    isCertain: change.isCertain ?? (row.isCertain && (equal?.isCertain ?? true)),
    ...join(equal, { quantity: row.quantity - left, scans: scans.slice(firstChanged) }),
  }
  return rows.flatMap((other) => {
    if (other === equal) return []
    if (other !== row) return [other]
    return left > 0
      ? [together, { ...row, id: newId(), quantity: left, scans: scans.slice(0, firstChanged) }]
      : [together]
  })
}

/** Somebody who taps so soon after the last card has shown up, in milliseconds, still means the card before. */
const ALREADY_TAPPING = 300

/** Every new card moves the others up by one place. */
export function rowMeant(rows: SessionRow[], tapped: SessionRow, sinceLastCard: number): SessionRow {
  if (sinceLastCard > ALREADY_TAPPING) return tapped
  return rows[rows.findIndex(({ id }) => id === tapped.id) + 1] ?? tapped
}

/** The languages that are only one tap away: the one of this card, the `usual` ones, and those of the other cards. */
export function quickLanguages(rows: SessionRow[], row: SessionRow, usual: Language[], count: number): Language[] {
  const likely = [...new Set([row.language, ...usual, ...rows.map(({ language }) => language)])].slice(0, count)
  return LANGUAGES.filter((candidate) => likely.includes(candidate))
}

export function totalsOf(rows: SessionRow[]): { cards: number; value: number } {
  return {
    cards: rows.reduce((sum, { quantity }) => sum + quantity, 0),
    value: rows.reduce((sum, row) => sum + row.quantity * (priceOf(row) ?? 0), 0),
  }
}
