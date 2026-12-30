import { Button, Loader, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { sortingQuery } from '../../api/binder.ts'
import { collectionsQuery } from '../../api/collections.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { collectionName } from '../../format.ts'
import { t } from './messages.ts'
import { SortList } from './SortList.tsx'
import classes from './SortPage.module.css'

const route = getRouteApi('/collections/$collectionId/sort')

/** Leads through the real binder, so that every new card gets to its pocket. */
export function SortPage() {
  const { collectionId } = route.useParams()
  const id = Number(collectionId)
  const collections = useQuery(collectionsQuery)
  const collection = collections.data?.find((candidate) => candidate.id === id)
  const sorting = useQuery({ ...sortingQuery(id), enabled: !!collection?.binderSheets })
  const name = collection && collectionName(collection)
  const error = collections.data ? sorting.error : collections.error

  return (
    <AppFrame
      title={name && t.putAwayIn(name)}
      header={
        <PageTitle
          back={{ to: '/collections/$collectionId', params: { collectionId }, label: t.backTo(name ?? t.putAway) }}
        >
          {t.putAway}
        </PageTitle>
      }
    >
      <div className={classes.page}>
        {error ? (
          <LoadError error={error} onRetry={() => void (collections.data ? sorting : collections).refetch()} />
        ) : !collections.data ? null : !collection ? (
          <>
            <Text mb="md">{t.collectionGone}</Text>
            <Button component={Link} to="/collections">
              {t.toCollections}
            </Button>
          </>
        ) : collection.binderSheets === 0 ? (
          <Rest title={t.noSheets} hint={t.noSheetsHint} collectionId={collectionId}>
            {t.setUpBinder}
          </Rest>
        ) : !sorting.data ? (
          <Loader size="sm" />
        ) : (
          <SortList
            // Whatever is checked off belongs to this list only.
            key={sorting.dataUpdatedAt}
            binder={sorting.data}
            nothingToDo={
              <Rest title={t.allDone} hint={t.nothingToDo} collectionId={collectionId}>
                {t.toBinder}
              </Rest>
            }
          />
        )}
      </div>
    </AppFrame>
  )
}

type RestProps = { title: string; hint: string; collectionId: string; children: ReactNode }

const Rest = ({ title, hint, collectionId, children }: RestProps) => (
  <>
    <Title order={2} size="h4">
      {title}
    </Title>
    <Text my="sm">{hint}</Text>
    <Button
      renderRoot={(props) => <Link {...props} to="/collections/$collectionId/binder" params={{ collectionId }} />}
    >
      {children}
    </Button>
  </>
)
