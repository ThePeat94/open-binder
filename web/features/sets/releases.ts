import type { SetInfo } from '../../../shared/api.ts'

export type Release = {
  name: string
  /** The largest set stands here when the main set has no printed cards. */
  main: SetInfo
  /** The ones with cards come first. */
  others: SetInfo[]
  /** Different cards in all of its sets. */
  owned: number
  /** The other sets that a search has found, if neither the name of the release nor the main set matches. */
  hits: SetInfo[]
}

/** Expects the sets of a release to follow each other with the main set first, as the server sends them. */
export const groupReleases = (sets: SetInfo[]): Release[] =>
  [...Map.groupBy(sets, ({ release }) => release.code).values()].flatMap(([main, ...others]) => {
    if (!main) return []
    return {
      name: others.length ? main.release.name : main.name,
      main,
      others: others.toSorted((a, b) => Number(b.owned > 0) - Number(a.owned > 0)),
      owned: others.reduce((sum, set) => sum + set.owned, main.owned),
      hits: [],
    }
  })

/** The releases that have at least one card. The ones with the most different cards come first. */
export const listStarted = (releases: Release[]) =>
  releases.filter(({ owned }) => owned > 0).toSorted((a, b) => b.owned - a.owned || a.main.cards - b.main.cards)

export function findReleases(releases: Release[], search: string): Release[] {
  const term = search.trim().toLowerCase()
  const matches = ({ name, code }: SetInfo) => name.toLowerCase().includes(term) || code === term
  return releases.flatMap((release) => {
    if (release.name.toLowerCase().includes(term) || matches(release.main)) return release
    const hits = release.others.filter(matches)
    return hits.length ? { ...release, hits } : []
  })
}

/** "Commander" for "Reality Fracture Commander", since the name of the release is already there. */
export function shortName({ name, release }: SetInfo): string {
  const rest = name.slice(release.name.length)
  const isLonger = name.toLowerCase().startsWith(release.name.toLowerCase()) && /^[ :]/.test(rest)
  return isLonger ? rest.replace(/^[ :]+/, '') : name
}
