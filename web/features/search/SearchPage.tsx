import { Text } from '@mantine/core'
import { useInfiniteQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import type { Sort } from '../../../shared/api.ts'
import { parseQuery } from '../../../shared/query.ts'
import { cardsQuery, useImport } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { LoadMore } from '../../components/LoadMore.tsx'
import { ResultToolbar } from '../../components/ResultToolbar.tsx'
import { ViewToggle } from '../../components/ViewToggle.tsx'
import { formatCards, formatPrice } from '../../format.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { ImportScreen } from '../import/ImportScreen.tsx'
import { CardGrid } from './CardGrid.tsx'
import { CardTable } from './CardTable.tsx'
import { FilterPanel } from './FilterPanel.tsx'
import { QueryInput } from './QueryInput.tsx'

const route = getRouteApi('/karten')
const SORT_OPTIONS: { value: Sort; label: string; descFirst?: boolean }[] = [
  { value: 'released', label: 'Neueste', descFirst: true },
  { value: 'name', label: 'Name' },
  { value: 'cmc', label: 'Manawert' },
  { value: 'price', label: 'Preis', descFirst: true },
]

export function SearchPage() {
  const { q, sort, desc, prints, view } = route.useSearch()
  const navigate = route.useNavigate()
  const update = (patch: Partial<{ q: string; sort: Sort; desc: boolean; prints: boolean; view: 'grid' | 'table' }>) =>
    void navigate({ search: (previous) => ({ ...previous, ...patch }), replace: true })

  const cardImport = useImport()
  const results = useInfiniteQuery(cardsQuery({ q, sort, desc, prints }))
  const cards = results.data?.pages.flatMap((page) => page.cards) ?? []
  const total = results.data?.pages[0]?.total ?? 0
  const { selectedId, open, panel } = useCardPanel(cards.map((card) => card.id))

  if (cardImport.status?.cards === 0) {
    return (
      <AppFrame header={null}>
        <ImportScreen status={cardImport.status} onStart={cardImport.start} />
      </AppFrame>
    )
  }

  return (
    <AppFrame
      header={
        <>
          <QueryInput value={q} onChange={(next) => update({ q: next })} />
          <ViewToggle view={view} onChange={(next) => update({ view: next })} />
        </>
      }
      filters={
        <FilterPanel
          query={q}
          onQueryChange={(next) => update(next ? { q: next } : { q: next, prints: false })}
          prints={prints}
          onPrintsChange={(next) => update({ prints: next })}
        />
      }
      filtersActive={prints || parseQuery(q).some((term) => term.kind !== 'name')}
      showResults={`${formatCards(total)} zeigen`}
      aside={panel}
    >
      {results.isError ? (
        <LoadError error={results.error} onRetry={() => void results.refetch()} />
      ) : (
        <>
          <ResultToolbar
            summary={formatCards(total)}
            sort={sort}
            desc={desc}
            options={SORT_OPTIONS}
            onSort={(nextSort, nextDesc) => update({ sort: nextSort, desc: nextDesc })}
          />
          {results.isSuccess && total === 0 && (
            <Text>Keine Karte passt zu dieser Suche. Entferne einen Filter oder prüfe die Schreibweise.</Text>
          )}
          {view === 'grid' ? (
            <CardGrid
              items={cards.map((card) => ({
                key: card.id,
                card,
                count: card.owned,
                note: formatPrice(card.price),
              }))}
              selectedId={selectedId}
              onSelect={open}
            />
          ) : (
            <CardTable
              cards={cards}
              selectedId={selectedId}
              onSelect={open}
              sort={sort}
              desc={desc}
              onSort={(nextSort, nextDesc) => update({ sort: nextSort, desc: nextDesc })}
            />
          )}
          <LoadMore results={results} />
        </>
      )}
    </AppFrame>
  )
}
