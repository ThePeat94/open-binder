import { Text } from '@mantine/core'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useMemo } from 'react'
import { type EntrySort, UNSORTED } from '../../../shared/collections.ts'
import { parseQuery } from '../../../shared/query.ts'
import { useAddAllToCollection } from '../../api/collections.ts'
import { collectionsQuery, entriesQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { LoadMore } from '../../components/LoadMore.tsx'
import { ResultToolbar } from '../../components/ResultToolbar.tsx'
import { ViewToggle } from '../../components/ViewToggle.tsx'
import { collectionName, formatCards, formatPrice } from '../../format.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { FilterPanel } from '../search/FilterPanel.tsx'
import { QueryInput } from '../search/QueryInput.tsx'
import { AddToCollection } from './AddToCollection.tsx'
import { CollectionHeading } from './CollectionHeading.tsx'
import classes from './CollectionPage.module.css'
import { CollectionValue } from './CollectionValue.tsx'
import { EntryGrid } from './EntryGrid.tsx'
import { EntryTable } from './EntryTable.tsx'
import { groupEntries } from './groups.ts'
import { t } from './messages.tsx'
import { SelectButton } from './SelectButton.tsx'
import { SelectionBar } from './SelectionBar.tsx'
import { useSelection } from './useSelection.ts'

const route = getRouteApi('/collections/$collectionId')
const SORT_OPTIONS: { value: EntrySort; label: string; descFirst?: boolean }[] = [
  { value: 'added', label: t.recentlyAdded, descFirst: true },
  { value: 'name', label: t.name },
  { value: 'color', label: t.color },
  { value: 'type', label: t.cardType },
  { value: 'cmc', label: t.manaValue },
  { value: 'rarity', label: t.rarity, descFirst: true },
  { value: 'set', label: t.set, descFirst: true },
  { value: 'price', label: t.price, descFirst: true },
  { value: 'quantity', label: t.quantity, descFirst: true },
  { value: 'released', label: t.newest, descFirst: true },
]

export function CollectionPage() {
  const { collectionId } = route.useParams()
  const { q, sort, desc, view } = route.useSearch()
  const navigate = route.useNavigate()
  const update = (patch: Partial<{ q: string; sort: EntrySort; desc: boolean; view: 'grid' | 'table' }>) =>
    void navigate({ search: (previous) => ({ ...previous, ...patch }), replace: true })

  const id = collectionId === 'all' ? undefined : Number(collectionId)
  const collections = useQuery(collectionsQuery)
  const collection = collections.data?.find((candidate) => candidate.id === id)
  const results = useInfiniteQuery(entriesQuery({ collection: id, q, sort, desc }))
  const addAll = useAddAllToCollection(UNSORTED)
  const entries = useMemo(() => results.data?.pages.flatMap((page) => page.entries) ?? [], [results.data])
  const groups = useMemo(() => groupEntries(results.data?.pages ?? []), [results.data])
  const summary = results.data?.pages[0]
  // Comes before the open card, so that Escape ends the selection first.
  const selection = useSelection(entries)
  const { selectedId, open, panel } = useCardPanel(entries.map((entry) => entry.cardId))

  const isEmpty = summary?.total === 0
  const isSelecting = selection.copies !== null
  const isMissing = id !== undefined && collections.isSuccess && !collection

  return (
    <AppFrame
      header={
        <>
          <QueryInput
            value={q}
            onChange={(next) => update({ q: next })}
            placeholder={t.searchIn(collectionName(collection))}
          />
          <ViewToggle view={view} onChange={(next) => update({ view: next })} />
        </>
      }
      filters={<FilterPanel query={q} onQueryChange={(next) => update({ q: next })} />}
      filtersActive={parseQuery(q).some((term) => term.kind !== 'name')}
      showResults={t.showCards(formatCards(summary?.cards ?? 0))}
      aside={panel}
    >
      {isMissing ? (
        <Text>{t.collectionGone}</Text>
      ) : results.isError ? (
        <LoadError error={results.error} onRetry={() => void results.refetch()} />
      ) : (
        <>
          <CollectionHeading collection={collection}>
            {(isSelecting || !isEmpty) && <SelectButton {...selection} />}
          </CollectionHeading>
          {id === UNSORTED && collection && collection.cards > 0 && (
            <div className={classes.unsorted}>
              <Text>{t.unsorted}</Text>
              <AddToCollection
                cards={collection.cards}
                loading={addAll.isPending}
                onChoose={(to) => addAll.mutate({ to })}
              >
                {t.addAll}
              </AddToCollection>
            </div>
          )}
          {!(isEmpty && !q) && <CollectionValue collection={id} />}
          <ResultToolbar
            summary={`${formatCards(summary?.cards ?? 0)}, ${formatPrice(summary?.value ?? 0)}`}
            sort={sort}
            desc={desc}
            options={SORT_OPTIONS}
            onSort={(nextSort, nextDesc) => update({ sort: nextSort, desc: nextDesc })}
          />
          {selection.copies && (
            <SelectionBar
              copies={[...selection.copies.values()]}
              search={{ collection: id, q }}
              selection={selection}
            />
          )}
          {isEmpty && q && <Text>{t.noMatch}</Text>}
          {isEmpty && !q && id === UNSORTED && <Text>{t.nothingToSort}</Text>}
          {isEmpty && !q && id !== UNSORTED && <Text>{t.noCards}</Text>}
          {!isEmpty &&
            (view === 'grid' ? (
              <EntryGrid groups={groups} sort={sort} selectedId={selectedId} onSelect={open} selection={selection} />
            ) : (
              <EntryTable
                groups={groups}
                sort={sort}
                showCollection={!collection}
                selectedId={selectedId}
                onSelect={open}
                selection={selection}
              />
            ))}
          <LoadMore results={results} />
          {isSelecting && <div className={classes.underBar} />}
        </>
      )}
    </AppFrame>
  )
}
