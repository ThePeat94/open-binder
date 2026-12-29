import { ActionIcon, Menu, SegmentedControl, VisuallyHidden } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconArrowLeft, IconClipboardText } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { deckQuery } from '../../api/decks.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { formatCards } from '../../format.ts'
import { useIsWide } from '../../useIsWide.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { FilterPanel } from '../search/FilterPanel.tsx'
import { hasFilters } from '../search/filters.ts'
import { QueryInput } from '../search/QueryInput.tsx'
import { DeckBesideSearch } from './DeckBesideSearch.tsx'
import { DeckMat } from './DeckMat.tsx'
import { DeckMenu } from './DeckMenu.tsx'
import classes from './DeckPage.module.css'
import { DeckSearch } from './DeckSearch.tsx'
import { DeckStats } from './DeckStats.tsx'
import { DeckView } from './DeckView.tsx'
import { EditDeck } from './EditDeck.tsx'
import { commanderQuery } from './fitQuery.ts'
import { shownCardIds } from './groupDeck.ts'
import { ImportListModal } from './ListModals.tsx'
import { t } from './messages.ts'
import { useComparison } from './useComparison.ts'
import { useDeckLayout } from './useDeckLayout.ts'
import { COMMANDER_FOUND, useDeckSearch, useDeckUrl } from './useDeckSearch.ts'

const route = getRouteApi('/decks/$deckId')

export function DeckPage() {
  const id = Number(route.useParams().deckId)
  const { tab, q, to, update } = useDeckUrl()
  const navigate = useNavigate()
  const isWide = useIsWide()
  const { data: deck, error, refetch } = useQuery(deckQuery(id))
  const { cards, total } = useDeckSearch(deck)
  const isSearching = tab === 'search'
  const { grouping } = useDeckLayout()
  const { selectedId, open, panel } = useCardPanel(
    isSearching ? cards.map((card) => card.id) : shownCardIds(deck?.list ?? [], grouping),
    { deck },
  )
  const [isCompared, setCompared] = useComparison()
  const [isImporting, importActions] = useDisclosure(false)
  const [isEditing, editActions] = useDisclosure(false)

  // The commander can also come from a pasted list, and the back button can lead to the search for one again.
  const isSearchDone =
    deck?.list.some(({ section }) => section === 'commander') &&
    to === 'commander' &&
    q.startsWith(commanderQuery(deck.format))
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when a commander is there
  useEffect(() => {
    if (isSearchDone) update(COMMANDER_FOUND)
  }, [isSearchDone])

  if (!deck || error) {
    return <AppFrame header={null}>{error && <LoadError error={error} onRetry={() => void refetch()} />}</AppFrame>
  }

  const beside = isSearching ? (
    <DeckBesideSearch deck={deck} selectedId={selectedId} onSelect={open} />
  ) : (
    deck.cards > 0 && (
      <section aria-label={t.statistics}>
        <DeckStats deck={deck} />
      </section>
    )
  )

  return (
    <AppFrame
      title={deck.name}
      header={
        <>
          {(isWide || !isSearching) && (
            <ActionIcon component={Link} to="/decks" aria-label={t.backToDecks}>
              <IconArrowLeft size={20} />
            </ActionIcon>
          )}
          {(isWide || isSearching) && (
            <div className={classes.search} data-below={isSearching || undefined}>
              <QueryInput
                value={q}
                onChange={(next) => update({ q: next, tab: 'search' })}
                placeholder={t.searchForDeck}
              />
            </div>
          )}
          <SegmentedControl
            className={classes.tabs}
            aria-label={t.view}
            fullWidth={!isWide}
            flex={isWide ? undefined : 1}
            value={isWide && !isSearching ? 'deck' : tab}
            onChange={(next) => update({ tab: next as typeof tab, card: '' })}
            data={[
              { value: 'deck', label: t.deck },
              { value: 'search', label: t.search },
              ...(isWide ? [] : [{ value: 'stats', label: t.statistics }]),
            ]}
          />
          <DeckMenu deck={deck} onEdit={editActions.open} onDeleted={() => void navigate({ to: '/decks' })}>
            <Menu.Item leftSection={<IconClipboardText size={16} />} onClick={importActions.open}>
              {t.pasteList}
            </Menu.Item>
            <Menu.CheckboxItem closeMenuOnClick checked={isCompared} onChange={setCompared}>
              {t.compare}
            </Menu.CheckboxItem>
            <Menu.Divider />
          </DeckMenu>
        </>
      }
      filters={isSearching && <FilterPanel query={q} onQueryChange={(next) => update({ q: next })} />}
      filtersActive={hasFilters(q)}
      showResults={t.showCards(formatCards(total))}
      aside={panel ?? (isWide ? beside : null)}
    >
      {isSearching ? (
        <div className={classes.results}>
          <VisuallyHidden component="h1">{deck.name}</VisuallyHidden>
          <DeckSearch deck={deck} selectedId={selectedId} onSelect={open} />
        </div>
      ) : (
        <>
          <div className={classes.mat}>
            <DeckMat deck={deck} onEdit={editActions.open} />
          </div>
          {tab === 'stats' && !isWide ? (
            <DeckStats deck={deck} />
          ) : (
            <DeckView deck={deck} selectedId={selectedId} onSelect={open} onImport={importActions.open} />
          )}
        </>
      )}
      <ImportListModal deck={deck} opened={isImporting} onClose={importActions.close} />
      <EditDeck deck={deck} opened={isEditing} onClose={editActions.close} />
    </AppFrame>
  )
}
