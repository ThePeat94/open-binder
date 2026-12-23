import { SegmentedControl } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { parseQuery } from '../../../shared/query.ts'
import { deckQuery } from '../../api/decks.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { runUndo } from '../../components/undo.tsx'
import { formatCards } from '../../format.ts'
import { useIsWide } from '../../useIsWide.ts'
import { useShortcuts } from '../../useShortcuts.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { FilterPanel } from '../search/FilterPanel.tsx'
import { QueryInput } from '../search/QueryInput.tsx'
import { DeckHeading } from './DeckHeading.tsx'
import classes from './DeckPage.module.css'
import { DeckSearch } from './DeckSearch.tsx'
import { DeckStats } from './DeckStats.tsx'
import { DeckView } from './DeckView.tsx'
import { shownCardIds } from './groupDeck.ts'
import { ImportListModal } from './ListModals.tsx'
import { useDeckSearch, useDeckUrl } from './useDeckSearch.ts'

const route = getRouteApi('/decks/$deckId')

export function DeckPage() {
  const id = Number(route.useParams().deckId)
  const { tab, q, update } = useDeckUrl()
  const isWide = useIsWide()
  const { data: deck, error, refetch } = useQuery(deckQuery(id))
  const { cards, total } = useDeckSearch(deck)
  const isSearching = tab === 'search'
  const { selectedId, open, panel } = useCardPanel(
    isSearching ? cards.map((card) => card.id) : shownCardIds(deck?.list ?? []),
  )
  const [importing, importActions] = useDisclosure(false)
  useShortcuts({ z: runUndo })

  if (!deck || error) {
    return <AppFrame header={null}>{error && <LoadError error={error} onRetry={() => void refetch()} />}</AppFrame>
  }

  const heading = <DeckHeading deck={deck} onImport={importActions.open} />
  const search = (
    <QueryInput
      value={q}
      onChange={(next) => update({ q: next, tab: 'search' })}
      placeholder="Karten für das Deck suchen"
    />
  )
  const tabs = (
    <SegmentedControl
      aria-label="Ansicht"
      fullWidth={!isWide}
      value={isWide && !isSearching ? 'deck' : tab}
      onChange={(next) => update({ tab: next as typeof tab, card: '' })}
      data={[
        { value: 'deck', label: 'Deck' },
        { value: 'search', label: 'Suche' },
        ...(isWide ? [] : [{ value: 'stats', label: 'Statistik' }]),
      ]}
    />
  )
  const view = (
    <DeckView deck={deck} beside={isSearching} selectedId={selectedId} onSelect={open} onImport={importActions.open} />
  )

  const beside = isSearching ? (
    <section aria-label="Deck">{view}</section>
  ) : (
    deck.cards > 0 && (
      <section aria-label="Statistik">
        <DeckStats deck={deck} />
      </section>
    )
  )

  return (
    <AppFrame
      header={
        isWide ? (
          <>
            {search}
            {tabs}
          </>
        ) : isSearching ? (
          search
        ) : (
          heading
        )
      }
      filters={isSearching && <FilterPanel query={q} onQueryChange={(next) => update({ q: next })} />}
      filtersActive={parseQuery(q).some((term) => term.kind !== 'name')}
      showResults={`${formatCards(total)} zeigen`}
      aside={panel ?? (isWide ? beside : null)}
    >
      {!isWide && <div className={classes.tabs}>{tabs}</div>}
      {isWide && !isSearching && <div className={classes.heading}>{heading}</div>}
      {isSearching ? (
        <DeckSearch deck={deck} selectedId={selectedId} onSelect={open} />
      ) : tab === 'stats' && !isWide ? (
        <DeckStats deck={deck} />
      ) : (
        view
      )}
      <ImportListModal deck={deck} opened={importing} onClose={importActions.close} />
    </AppFrame>
  )
}
