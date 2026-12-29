import type { EntryPage } from '../../../shared/collections.ts'

export type ListedEntry = EntryPage['entries'][number]
export type EntryGroup = {
  /** Null for a list without groups. */
  key: string | null
  /** In the whole group, also what is not loaded yet. */
  cards: number
  entries: ListedEntry[]
}

/** The entries come in the order of their groups, so a group can go on in the next page. */
export function groupEntries(pages: Pick<EntryPage, 'groups' | 'entries'>[]): EntryGroup[] {
  const groups: EntryGroup[] = []
  for (const { groups: sizes, entries } of pages) {
    for (const entry of entries) {
      let last = groups.at(-1)
      if (!last || last.key !== entry.group) {
        last = { key: entry.group, cards: sizes[entry.group ?? ''] ?? 0, entries: [] }
        groups.push(last)
      }
      last.entries.push(entry)
    }
  }
  return groups
}
