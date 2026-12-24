import { Text } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { type Collection, UNSORTED } from '../../../shared/collections.ts'
import { moversQuery } from '../../api/prices.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { formatCards, formatPrice } from '../../format.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { PriceMovers } from '../prices/PriceMovers.tsx'
import { ValueHistory } from '../prices/ValueHistory.tsx'
import classes from './CollectionsPage.module.css'
import { ImportCards } from './ImportDialog.tsx'
import { NewCollection } from './NewCollection.tsx'

const route = getRouteApi('/collections')
const MOVERS_PER_LIST = 8

export function CollectionsPage() {
  const { days, by } = route.useSearch()
  const navigate = route.useNavigate()
  const collections = useQuery(collectionsQuery)

  const list = collections.data ?? []
  const own = list.filter(({ id }) => id !== UNSORTED)
  const unsorted = list.find(({ id }) => id === UNSORTED)
  const cards = list.reduce((sum, collection) => sum + collection.cards, 0)
  const value = list.reduce((sum, collection) => sum + collection.value, 0)

  const { data: movers } = useQuery({ ...moversQuery({ days, by, limit: MOVERS_PER_LIST }), enabled: cards > 0 })
  const { selectedId, open, panel } = useCardPanel(
    movers ? [...movers.gains, ...movers.losses].map(({ card }) => card.id) : [],
  )

  return (
    <AppFrame header={<PageTitle>Sammlung</PageTitle>} aside={panel}>
      <div className={classes.page}>
        {collections.isError && <LoadError error={collections.error} onRetry={() => void collections.refetch()} />}
        {collections.isSuccess && (
          <>
            {cards > 0 && (
              <div className={classes.overview}>
                <p className={classes.total}>
                  <strong className="mono">{formatPrice(value)}</strong> für {formatCards(cards)}
                </p>
                <ValueHistory height={200} />
              </div>
            )}
            {cards === 0 && (
              <Text mb="lg">
                Hier siehst du, was du besitzt. Importiere deine Karten aus einer anderen App, oder leg eine Kollektion
                an, zum Beispiel für einen Ordner oder eine Box, und füge Karten über die{' '}
                <Link to="/cards">Kartensuche</Link> hinzu.
              </Text>
            )}
            <ul className={classes.list}>
              {cards > 0 && <Row id="all" collection={{ name: 'Alle Karten', cards, value }} />}
              {own.map((collection) => (
                <Row key={collection.id} id={String(collection.id)} collection={collection} />
              ))}
              {unsorted && unsorted.cards > 0 && <Row id={String(UNSORTED)} collection={unsorted} />}
            </ul>
            <NewCollection
              label="Kollektion anlegen"
              variant={own.length ? 'default' : 'filled'}
              onCreated={({ id }) =>
                void navigate({ to: '/collections/$collectionId', params: { collectionId: String(id) } })
              }
            />
            <ImportCards />
            {cards > 0 && movers && (
              <PriceMovers
                movers={movers}
                days={days}
                by={by}
                onChange={(patch) =>
                  void navigate({
                    search: (previous) => ({ ...previous, ...patch }),
                    replace: true,
                    resetScroll: false,
                  })
                }
                selectedId={selectedId}
                onSelect={open}
              />
            )}
          </>
        )}
      </div>
    </AppFrame>
  )
}

function Row({ id, collection }: { id: string; collection: Pick<Collection, 'name' | 'cards' | 'value'> }) {
  return (
    <li>
      <Link className={classes.row} to="/collections/$collectionId" params={{ collectionId: id }}>
        <span className={classes.name}>{collection.name}</span>
        <span className={classes.cards}>{formatCards(collection.cards)}</span>
        <span className={`${classes.value} mono`}>{formatPrice(collection.value)}</span>
      </Link>
    </li>
  )
}
