import { Box, Button, Text } from '@mantine/core'
import { IconChartLine, IconNotebook } from '@tabler/icons-react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { collectionsQuery } from '../../api/collections.ts'
import { entriesQuery } from '../../api/entries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { LoadMore } from '../../components/LoadMore.tsx'
import { ResultToolbar } from '../../components/ResultToolbar.tsx'
import { ViewToggle } from '../../components/ViewToggle.tsx'
import { collectionName, formatCards, formatPrice } from '../../format.ts'
import { type EntrySort, UNSORTED } from '../../shared/collections.ts'
import { useStored } from '../../useStored.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { ActiveFilters } from '../search/ActiveFilters.tsx'
import { FilterPanel } from '../search/FilterPanel.tsx'
import { hasFilters } from '../search/filters.ts'
import { QueryInput } from '../search/QueryInput.tsx'
import { WaitingCards } from '../sorting/WaitingCards.tsx'
import { CollectionMat } from './CollectionMat.tsx'
import classes from './CollectionPage.module.css'
import { EntryGrid } from './EntryGrid.tsx'
import { EntryTable } from './EntryTable.tsx'
import { groupEntries } from './groups.ts'
import { t } from './messages.tsx'
import { OverTime } from './OverTime.tsx'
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
  const [isHistoryOpen, setHistoryOpen] = useStored('value-history-open', false)
  const entries = useMemo(() => results.data?.pages.flatMap((page) => page.entries) ?? [], [results.data])
  const groups = useMemo(() => groupEntries(results.data?.pages ?? []), [results.data])
  const summary = results.data?.pages[0]
  // While another order loads, the cards still have the one before.
  const shownSort = summary?.sort ?? sort
  // Comes before the open card, so that Escape ends the selection first.
  const selection = useSelection(entries)
  const { selectedId, open, panel } = useCardPanel(
    entries.map((entry) => entry.cardId),
    { collectionId: id },
  )

  const error = results.error ?? (collections.data ? null : collections.error)
  const isEmpty = summary?.total === 0
  const isSelecting = selection.copies !== null
  const hasCards = isSelecting || Boolean(q) || summary?.total !== 0
  const isMissing = id !== undefined && collections.isSuccess && !collection

  return (
    <AppFrame
      title={collections.data && !isMissing ? collectionName(collection) : undefined}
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
      filters={<FilterPanel query={q} onQueryChange={(next) => update({ q: next })} within={{ collection: id }} />}
      filtersActive={hasFilters(q)}
      showResults={t.showCards(formatCards(summary?.cards ?? 0))}
      aside={panel}
    >
      {isMissing ? (
        <Text>{t.collectionGone}</Text>
      ) : error ? (
        <LoadError error={error} onRetry={() => void Promise.all([collections.refetch(), results.refetch()])} />
      ) : !collections.data ? null : (
        <>
          <CollectionMat collection={collection} collections={collections.data} />
          {collection && <WaitingCards collection={collection} />}
          <div className={classes.list}>
            <ActiveFilters query={q} onQueryChange={(next) => update({ q: next })} />
            {hasCards && (
              <ResultToolbar
                summary={
                  <span className={classes.tools}>
                    <SelectButton {...selection} />
                    {collection && id !== UNSORTED && (
                      <Button
                        size="xs"
                        px={{ base: 8, sm: 10 }}
                        variant="subtle"
                        color="gray"
                        aria-label={t.binder}
                        renderRoot={(props) => (
                          <Link {...props} to="/collections/$collectionId/binder" params={{ collectionId }} />
                        )}
                      >
                        <IconNotebook size={20} />
                        <span className={classes.binder}>{t.binder}</span>
                      </Button>
                    )}
                    <Button
                      size="xs"
                      px={{ base: 8, sm: 10 }}
                      variant={isHistoryOpen ? 'default' : 'subtle'}
                      color="gray"
                      aria-label={t.overTime}
                      aria-expanded={isHistoryOpen}
                      onClick={() => setHistoryOpen(!isHistoryOpen)}
                    >
                      <IconChartLine size={20} />
                      <Box component="span" visibleFrom="sm" ml={6}>
                        {t.overTime}
                      </Box>
                    </Button>
                    {q && summary && (
                      <span>
                        {formatCards(summary.cards)}, {formatPrice(summary.value)}
                      </span>
                    )}
                  </span>
                }
                sort={sort}
                desc={desc}
                options={SORT_OPTIONS}
                onSort={(nextSort, nextDesc) => update({ sort: nextSort, desc: nextDesc })}
              />
            )}
            {hasCards && isHistoryOpen && (
              <section className={classes.value} aria-label={t.overTime}>
                <OverTime collection={id} height={160} />
              </section>
            )}
            {selection.copies && (
              <SelectionBar
                copies={[...selection.copies.values()]}
                search={{ collection: id, q }}
                selection={selection}
              />
            )}
            {isEmpty && q && (
              <div className={classes.noMatch}>
                <Text>{t.noMatch}</Text>
                <Button variant="default" renderRoot={(props) => <Link {...props} to="/cards" search={{ q }} />}>
                  {t.searchAllCards}
                </Button>
              </div>
            )}
            {isEmpty && !q && <Text>{id === UNSORTED ? t.nothingToSort : t.noCards}</Text>}
            {!isEmpty &&
              (view === 'grid' ? (
                <EntryGrid
                  groups={groups}
                  sort={shownSort}
                  showCollection={id === undefined}
                  selectedId={selectedId}
                  onSelect={open}
                  selection={selection}
                />
              ) : (
                <EntryTable
                  groups={groups}
                  sort={shownSort}
                  showCollection={id === undefined}
                  selectedId={selectedId}
                  onSelect={open}
                  selection={selection}
                />
              ))}
            <LoadMore results={results} />
            {isSelecting && <div className={classes.underBar} />}
          </div>
        </>
      )}
    </AppFrame>
  )
}
