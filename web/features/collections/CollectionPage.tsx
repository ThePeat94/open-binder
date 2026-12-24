import { Text } from '@mantine/core'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { type EntrySort, UNSORTED } from '../../../shared/collections.ts'
import { parseQuery } from '../../../shared/query.ts'
import { useAddAllToCollection } from '../../api/collections.ts'
import { collectionsQuery, entriesQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { LoadMore } from '../../components/LoadMore.tsx'
import { ResultToolbar } from '../../components/ResultToolbar.tsx'
import { ViewToggle } from '../../components/ViewToggle.tsx'
import { collectionName, FINISH_LABEL, formatCards, formatPrice } from '../../format.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { CardGrid } from '../search/CardGrid.tsx'
import { FilterPanel } from '../search/FilterPanel.tsx'
import { QueryInput } from '../search/QueryInput.tsx'
import { AddToCollection } from './AddToCollection.tsx'
import { CollectionHeading } from './CollectionHeading.tsx'
import classes from './CollectionPage.module.css'
import { CollectionValue } from './CollectionValue.tsx'
import { EntryTable } from './EntryTable.tsx'

const route = getRouteApi('/collections/$collectionId')
const SORT_OPTIONS: { value: EntrySort; label: string; descFirst?: boolean }[] = [
  { value: 'added', label: 'Zuletzt dazu', descFirst: true },
  { value: 'name', label: 'Name' },
  { value: 'price', label: 'Preis', descFirst: true },
  { value: 'quantity', label: 'Anzahl', descFirst: true },
  { value: 'cmc', label: 'Manawert' },
  { value: 'released', label: 'Neueste', descFirst: true },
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
  const entries = results.data?.pages.flatMap((page) => page.entries) ?? []
  const summary = results.data?.pages[0]
  const { selectedId, open, panel } = useCardPanel(entries.map((entry) => entry.cardId))

  const isEmpty = summary?.total === 0
  const isMissing = id !== undefined && collections.isSuccess && !collection

  return (
    <AppFrame
      header={
        <>
          <QueryInput
            value={q}
            onChange={(next) => update({ q: next })}
            placeholder={`In „${collectionName(collection)}“ suchen`}
          />
          <ViewToggle view={view} onChange={(next) => update({ view: next })} />
        </>
      }
      filters={<FilterPanel query={q} onQueryChange={(next) => update({ q: next })} />}
      filtersActive={parseQuery(q).some((term) => term.kind !== 'name')}
      showResults={`${formatCards(summary?.cards ?? 0)} zeigen`}
      aside={panel}
    >
      {isMissing ? (
        <Text>
          Diese Kollektion gibt es nicht mehr. <Link to="/collections">Zur Übersicht</Link>
        </Text>
      ) : results.isError ? (
        <LoadError error={results.error} onRetry={() => void results.refetch()} />
      ) : (
        <>
          <CollectionHeading collection={collection} />
          {id === UNSORTED && collection && collection.cards > 0 && (
            <div className={classes.unsorted}>
              <Text>Diese Karten gehören dir, liegen aber noch in keiner Kollektion.</Text>
              <AddToCollection
                cards={collection.cards}
                loading={addAll.isPending}
                onChoose={(to) => addAll.mutate({ to })}
              >
                Alle zu Kollektion hinzufügen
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
          {isEmpty && q && <Text>In dieser Kollektion passt keine Karte zur Suche.</Text>}
          {isEmpty && !q && id === UNSORTED && <Text>Hier ist nichts mehr zu sortieren.</Text>}
          {isEmpty && !q && id !== UNSORTED && (
            <Text>
              Noch keine Karten. Such eine in der <Link to="/cards">Kartensuche</Link> und füge sie dort hinzu.
            </Text>
          )}
          {!isEmpty &&
            (view === 'grid' ? (
              <CardGrid
                items={entries.map((entry) => ({
                  key: entry.id,
                  card: entry.card,
                  count: entry.quantity,
                  note: entry.finish === 'nonfoil' ? formatPrice(entry.price) : FINISH_LABEL[entry.finish],
                }))}
                selectedId={selectedId}
                onSelect={open}
              />
            ) : (
              <EntryTable entries={entries} showCollection={!collection} selectedId={selectedId} onSelect={open} />
            ))}
          <LoadMore results={results} />
        </>
      )}
    </AppFrame>
  )
}
