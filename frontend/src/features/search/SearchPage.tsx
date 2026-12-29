import { VisuallyHidden } from '@mantine/core'
import { useInfiniteQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useMemo } from 'react'
import { cardsQuery } from '../../api/cards.ts'
import { useImport } from '../../api/job.ts'
import { AddButton } from '../../components/AddButton.tsx'
import { AppFrame } from '../../components/AppFrame.tsx'
import { CardGrid, type GridItem } from '../../components/CardGrid.tsx'
import { CardsTabs } from '../../components/CardsTabs.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { LoadMore } from '../../components/LoadMore.tsx'
import { t as areas } from '../../components/messages.ts'
import { ResultToolbar } from '../../components/ResultToolbar.tsx'
import { ViewToggle } from '../../components/ViewToggle.tsx'
import { formatCards, formatPrice, fullName } from '../../format.ts'
import type { Sort } from '../../shared/api.ts'
import { parseQuery } from '../../shared/query.ts'
import { AddTarget } from '../card/AddTarget.tsx'
import { useAddCard } from '../card/useAddCard.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { ImportScreen } from '../import/ImportScreen.tsx'
import { ActiveFilters } from './ActiveFilters.tsx'
import { CardTable } from './CardTable.tsx'
import { Examples } from './Examples.tsx'
import { FilterPanel } from './FilterPanel.tsx'
import { t } from './messages.ts'
import { NoMatch } from './NoMatch.tsx'
import { QueryInput } from './QueryInput.tsx'
import { SORT_OPTIONS } from './sortOptions.ts'

const route = getRouteApi('/cards')

export function SearchPage() {
  const { q, sort, desc, prints, view } = route.useSearch()
  const navigate = route.useNavigate()
  const update = (patch: Partial<{ q: string; sort: Sort; desc: boolean; prints: boolean; view: 'grid' | 'table' }>) =>
    void navigate({ search: (previous) => ({ ...previous, ...patch }), replace: true })

  const cardImport = useImport()
  const results = useInfiniteQuery(cardsQuery({ q, sort, desc, prints }))
  const cards = useMemo(() => results.data?.pages.flatMap((page) => page.cards) ?? [], [results.data])
  const total = results.data?.pages[0]?.total ?? 0
  const { add } = useAddCard()
  const items = useMemo(
    () =>
      cards.map(
        (card): GridItem => ({
          key: card.id,
          card,
          count: card.owned,
          note: sort === 'number' ? `#${card.collectorNumber}` : formatPrice(card.price),
          action: <AddButton label={t.add(fullName(card))} onClick={() => add(card)} />,
        }),
      ),
    [cards, sort, add],
  )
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
      title={areas.cards}
      header={
        <>
          <QueryInput value={q} onChange={(next) => update({ q: next })} />
          <ViewToggle view={view} onChange={(next) => update({ view: next })} />
        </>
      }
      filters={
        <FilterPanel
          query={q}
          onQueryChange={(next) => update({ q: next })}
          prints={prints}
          onPrintsChange={(next) => update({ prints: next })}
        />
      }
      filtersActive={prints || parseQuery(q).some((term) => term.kind !== 'name')}
      showResults={t.showCards(formatCards(total))}
      aside={panel}
    >
      {results.isError ? (
        <LoadError error={results.error} onRetry={() => void results.refetch()} />
      ) : (
        <>
          <VisuallyHidden component="h1">{areas.cards}</VisuallyHidden>
          <CardsTabs value="/cards" />
          {q || prints ? (
            <ActiveFilters
              query={q}
              onQueryChange={(next) => update({ q: next })}
              prints={prints}
              onPrintsChange={(next) => update({ prints: next })}
            />
          ) : (
            <Examples onChoose={(next) => update({ q: next })} />
          )}
          <ResultToolbar
            summary={formatCards(total)}
            sort={sort}
            desc={desc}
            options={SORT_OPTIONS}
            onSort={(nextSort, nextDesc) => update({ sort: nextSort, desc: nextDesc })}
          >
            <AddTarget />
          </ResultToolbar>
          {results.isSuccess && total === 0 && <NoMatch query={q} onQueryChange={(next) => update({ q: next })} />}
          {view === 'grid' ? (
            <CardGrid items={items} selectedId={selectedId} onSelect={open} />
          ) : (
            <CardTable
              cards={cards}
              selectedId={selectedId}
              onSelect={open}
              onAdd={add}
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
