import { Text } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { UNSORTED } from '../../../shared/collections.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { formatCards, formatPrice } from '../../format.ts'
import { ValueHistory } from '../prices/ValueHistory.tsx'
import { CollectionList } from './CollectionList.tsx'
import classes from './CollectionsPage.module.css'
import { ImportCards } from './ImportDialog.tsx'
import { t } from './messages.tsx'
import { NewCollection } from './NewCollection.tsx'

const route = getRouteApi('/collections')

export function CollectionsPage() {
  const navigate = route.useNavigate()
  const collections = useQuery(collectionsQuery)

  const list = collections.data ?? []
  const cards = list.reduce((sum, collection) => sum + collection.cards, 0)
  const value = list.reduce((sum, collection) => sum + collection.value, 0)

  return (
    <AppFrame header={<PageTitle>{t.collections}</PageTitle>}>
      <div className={classes.page}>
        {collections.isError && <LoadError error={collections.error} onRetry={() => void collections.refetch()} />}
        {collections.isSuccess && (
          <>
            {cards > 0 && (
              <div className={classes.overview}>
                <p className={classes.total}>{t.total(formatPrice(value), formatCards(cards))}</p>
                <ValueHistory height={200} />
              </div>
            )}
            {cards === 0 && <Text mb="lg">{t.nothingOwned}</Text>}
            <CollectionList collections={list} total={{ cards, value }} />
            <NewCollection
              label={t.createCollection}
              variant={list.some(({ id }) => id !== UNSORTED) ? 'default' : 'filled'}
              onCreated={({ id }) =>
                void navigate({ to: '/collections/$collectionId', params: { collectionId: String(id) } })
              }
            />
            <ImportCards />
          </>
        )}
      </div>
    </AppFrame>
  )
}
