import type { CardSummary } from '../../shared/api.ts'
import type { Binder, BinderSettings } from '../../shared/collections.ts'
import { describeGroup, markColor } from '../collections/describeGroup.ts'
import { groupEntries } from '../collections/groups.ts'
import type { Group } from './BinderView.tsx'
import { t } from './messages.ts'
import { fillGaps, isByNumber, type PocketCard, skipEmptyPages, toPockets, type UnknownGap } from './pockets.ts'

export type EntryGroup = Omit<Group, 'cards'> & { cards: PocketCard[] }

export function toGroups({ order, entries }: Pick<Binder, 'order' | 'entries'>, eachCopy: boolean): EntryGroup[] {
  const by = order[0]?.by ?? 'name'
  return groupEntries([{ groups: {}, entries }]).map((group) => ({
    key: group.key ?? '',
    label: describeGroup(by, group),
    color: markColor(by, group.key ?? ''),
    cards: toPockets(group.entries, eachCopy),
  }))
}

type Pages = Pick<BinderSettings, 'columns' | 'rows' | 'gaps' | 'emptyPages'>

/** Keeps pockets free for the missing cards, when the binder has gaps. `cardAt` knows those that are loaded. */
export function addGaps(
  groups: EntryGroup[],
  { order, sets }: Pick<Binder, 'order' | 'sets'>,
  { columns, rows, gaps, emptyPages }: Pages,
  cardAt: (gap: UnknownGap) => CardSummary | undefined,
): Group[] {
  if (!gaps || !isByNumber(order)) return groups
  const isDescending = order[1]?.desc
  return groups.map((group) => {
    const { cards: size, places } = sets[group.key] ?? { cards: 0, places: {} }
    const turned = (place = 0) => (isDescending ? size + 1 - place : place)
    const gapAt = (at: number) => {
      const gap = { code: group.key, place: turned(at) }
      const card = cardAt(gap)
      return card ? { card, isMissing: true } : gap
    }
    const cards = fillGaps(group.cards, size, (cardId) => turned(places[cardId]), gapAt)
    return {
      ...group,
      progress: t.shortProgress(Object.keys(places).length, size),
      cards: emptyPages ? cards : skipEmptyPages(cards, columns * rows),
    }
  })
}
