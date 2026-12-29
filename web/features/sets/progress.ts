import type { SetInfo } from '../../../shared/api.ts'

/** So that a promo set with a single card does not come before a large one that is almost full. */
const MIN_CARDS = 20
const weight = ({ owned, cards }: SetInfo) => owned / Math.max(cards, MIN_CARDS)

/** The sets that have at least one card, the fullest ones first. */
export const listStarted = (sets: SetInfo[]) =>
  sets.filter(({ owned }) => owned > 0).toSorted((a, b) => weight(b) - weight(a))

export const matchesSet = ({ name, code }: SetInfo, search: string) => {
  const term = search.trim().toLowerCase()
  return name.toLowerCase().includes(term) || code === term
}
