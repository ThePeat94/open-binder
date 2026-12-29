import { FORMAT_LABEL, type Format } from '../../../shared/api.ts'
import type { DeckSummary } from '../../../shared/decks.ts'

export const DECK_SORTS = ['changed', 'name', 'price', 'format'] as const
export type DeckSort = (typeof DECK_SORTS)[number]

/** An empty value leaves its field out. */
export type DeckFilter = {
  q: string
  format: Format | 'none' | ''
  /** Letters of colors that a deck must all have, or "c" for colorless decks. */
  colors: string
  label: string
}

/** The words can be in the name, the labels and the names of the commanders. */
export function findDecks(decks: DeckSummary[], { q, format, colors, label }: DeckFilter): DeckSummary[] {
  const words = simplify(q).split(/\s+/)
  return decks.filter((deck) => {
    const text = simplify([deck.name, ...deck.labels, ...deck.commanders].join(' '))
    return (
      words.every((word) => text.includes(word)) &&
      (format === '' || format === (deck.format ?? 'none')) &&
      (colors === 'c' ? deck.colors.length === 0 : [...colors].every((color) => isIn(deck, color))) &&
      (label === '' || deck.labels.includes(label))
    )
  })
}

const isIn = ({ colors }: DeckSummary, letter: string) => colors.some((color) => color.toLowerCase() === letter)

const simplify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

const byName = (a: DeckSummary, b: DeckSummary) => a.name.localeCompare(b.name)
/** Decks without a format are last. */
const formatName = ({ format }: DeckSummary) => (format ? FORMAT_LABEL[format] : '\uffff')

const COMPARE: Record<DeckSort, (a: DeckSummary, b: DeckSummary) => number> = {
  changed: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  name: byName,
  price: (a, b) => b.price - a.price,
  format: (a, b) => formatName(a).localeCompare(formatName(b)) || byName(a, b),
}

/** Pinned decks are always first. */
export const sortDecks = (decks: DeckSummary[], sort: DeckSort) =>
  decks.toSorted((a, b) => Number(b.pinned) - Number(a.pinned) || COMPARE[sort](a, b))

export const labelsOf = (decks: Pick<DeckSummary, 'labels'>[]) =>
  [...new Set(decks.flatMap(({ labels }) => labels))].sort((a, b) => a.localeCompare(b))
