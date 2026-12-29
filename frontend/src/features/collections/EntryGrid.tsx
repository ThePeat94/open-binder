import { useMemo } from 'react'
import { CardGrid, type GridItem } from '../../components/CardGrid.tsx'
import { describeCopyShort, formatPrice } from '../../format.ts'
import type { EntrySort } from '../../shared/collections.ts'
import { CollectionLabel } from './CollectionLabel.tsx'
import classes from './EntryGrid.module.css'
import { GroupLabel } from './GroupLabel.tsx'
import type { EntryGroup, ListedEntry } from './groups.ts'
import { keyOf, type Selection } from './useSelection.ts'

type Props = {
  groups: EntryGroup[]
  sort: EntrySort
  showCollection: boolean
  selectedId: string
  onSelect: (id: string) => void
  selection: Selection
}

export function EntryGrid({ groups, sort, showCollection, selectedId, onSelect, selection }: Props) {
  const lists = useMemo(
    () =>
      groups.map((group) => ({ group, items: group.entries.map((entry) => toGridItem(entry, sort, showCollection)) })),
    [groups, sort, showCollection],
  )
  return lists.map(({ group, items }) => (
    <section key={group.key} className={classes.group}>
      {group.key !== null && (
        <h2>
          <GroupLabel sort={sort} group={group} />
        </h2>
      )}
      <CardGrid items={items} selectedId={selectedId} onSelect={onSelect} selection={selection} />
    </section>
  ))
}

const toGridItem = (entry: ListedEntry, sort: EntrySort, showCollection: boolean): GridItem => ({
  key: keyOf(entry),
  card: entry.card,
  count: entry.quantity,
  note: describeEntry(entry, sort),
  below: showCollection && <CollectionLabel entry={entry} />,
})

function describeEntry(entry: ListedEntry, sort: EntrySort) {
  const copy = describeCopyShort(entry, { unusualOnly: true })
  return (
    <span className={classes.note}>
      <span>{sort === 'set' ? `#${entry.card.collectorNumber}` : formatPrice(entry.price)}</span>
      {copy && <span>{copy}</span>}
    </span>
  )
}
