import type { SetInfo } from '../../../shared/api.ts'

/** The sets that have at least one card. The ones with the most different cards come first. */
export const listStarted = (sets: SetInfo[]) =>
  sets.filter(({ owned }) => owned > 0).toSorted((a, b) => b.owned - a.owned || a.cards - b.cards)

export const matchesSet = ({ name, code }: SetInfo, search: string) => {
  const term = search.trim().toLowerCase()
  return name.toLowerCase().includes(term) || code === term
}
