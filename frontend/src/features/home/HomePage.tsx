import { ActionIcon } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconSettings } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { collectionsQuery } from '../../api/collections.ts'
import { decksQuery } from '../../api/decks.ts'
import { latestEntriesQuery } from '../../api/entries.ts'
import { useImport } from '../../api/job.ts'
import { moversQuery } from '../../api/prices.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { CardGrid } from '../../components/CardGrid.tsx'
import { InstallHint } from '../../components/InstallHint.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { Logo } from '../../components/Logo.tsx'
import { Shelf } from '../../components/Shelf.tsx'
import { type Collection, UNSORTED } from '../../shared/collections.ts'
import { useIsWide } from '../../useIsWide.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { CollectionTile } from '../collections/CollectionTile.tsx'
import { ImportDialog } from '../collections/ImportDialog.tsx'
import { DeckTile } from '../decks/DeckTile.tsx'
import { ImportScreen } from '../import/ImportScreen.tsx'
import { PriceMovers } from '../prices/PriceMovers.tsx'
import { Hero } from './Hero.tsx'
import classes from './HomePage.module.css'
import { t } from './messages.ts'
import { StartTile } from './StartTile.tsx'

const route = getRouteApi('/')
const TILES = 4
const MOVERS_PER_LIST = 5

export function HomePage() {
  const { days, by } = route.useSearch()
  const navigate = route.useNavigate()
  const isWide = useIsWide()
  const cardImport = useImport()
  const collections = useQuery(collectionsQuery)
  const { data: decks } = useQuery(decksQuery)
  const { data: latest } = useQuery(latestEntriesQuery)
  const [isImporting, importActions] = useDisclosure(false)

  const all = collections.data ?? []
  const cards = all.reduce((sum, collection) => sum + collection.cards, 0)
  const value = all.reduce((sum, collection) => sum + collection.value, 0)
  const { data: movers } = useQuery({ ...moversQuery({ days, by, limit: MOVERS_PER_LIST }), enabled: cards > 0 })
  const latestCards = latest?.entries.map(({ card }) => card) ?? []
  const { selectedId, open, panel } = useCardPanel([
    ...latestCards.map(({ id }) => id),
    ...(movers ? [...movers.gains, ...movers.losses].map(({ card }) => card.id) : []),
  ])

  if (cardImport.status?.cards === 0) {
    return (
      <AppFrame>
        <ImportScreen status={cardImport.status} onStart={cardImport.start} />
      </AppFrame>
    )
  }
  if (collections.isError) {
    return (
      <AppFrame>
        <LoadError error={collections.error} onRetry={() => void collections.refetch()} />
      </AppFrame>
    )
  }
  if (!collections.isSuccess) return <AppFrame>{null}</AppFrame>

  const shownCollections = all.filter(({ id, cards }) => id !== UNSORTED || cards > 0).toSorted(byInterest)
  const shownDecks = decks?.filter(({ archived }) => !archived).toSorted((a, b) => Number(b.pinned) - Number(a.pinned))

  return (
    <AppFrame aside={panel}>
      <div className={classes.page}>
        {!isWide && (
          <>
            <div className={classes.brand}>
              <Logo size={30} />
              <span>Open Binder</span>
              <ActionIcon component={Link} to="/settings" aria-label={t.settings}>
                <IconSettings size={23} />
              </ActionIcon>
            </div>
            <InstallHint />
          </>
        )}
        <Hero cards={cards} value={value} latest={latestCards} onImport={importActions.open} />

        <Shelf title={t.collections} more={{ to: '/collections', label: t.allCollections }}>
          {shownCollections.length ? (
            <ul className={classes.tiles}>
              {shownCollections.slice(0, TILES).map((collection) => (
                <li key={collection.id}>
                  <CollectionTile collection={collection} />
                </li>
              ))}
            </ul>
          ) : (
            <StartTile to="/collections" title={t.newCollection} hint={t.collectionIdeas} />
          )}
        </Shelf>

        {shownDecks && (
          <Shelf title={t.decks} more={{ to: '/decks', label: t.allDecks }}>
            {shownDecks.length ? (
              <ul className={classes.tiles}>
                {shownDecks.slice(0, TILES).map((deck) => (
                  <li key={deck.id}>
                    <DeckTile deck={deck} />
                  </li>
                ))}
              </ul>
            ) : (
              <StartTile to="/decks" title={t.newDeck} hint={t.deckIdeas} />
            )}
          </Shelf>
        )}

        {latest && latest.entries.length > 0 && (
          <Shelf
            title={t.recentlyAdded}
            more={{ to: '/collections/$collectionId', params: { collectionId: 'all' }, label: t.showAll }}
          >
            <div className={classes.latest}>
              <CardGrid
                items={latest.entries.map(({ id, card, quantity }) => ({ key: id, card, count: quantity, note: null }))}
                selectedId={selectedId}
                onSelect={open}
              />
            </div>
          </Shelf>
        )}

        {cards > 0 && movers && (
          <PriceMovers
            movers={movers}
            days={days}
            by={by}
            onChange={(patch) =>
              void navigate({ search: (previous) => ({ ...previous, ...patch }), replace: true, resetScroll: false })
            }
            selectedId={selectedId}
            onSelect={open}
          />
        )}
      </div>
      <ImportDialog opened={isImporting} onClose={importActions.close} />
    </AppFrame>
  )
}

/** What is pinned, then where cards came in last. */
const byInterest = (a: Collection, b: Collection) =>
  Number(b.pinned) - Number(a.pinned) || (b.lastAddedAt ?? '').localeCompare(a.lastAddedAt ?? '')
