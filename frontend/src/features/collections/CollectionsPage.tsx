import { ActionIcon, Button, Select, Text, Title } from '@mantine/core'
import { useDisclosure, useLocalStorage } from '@mantine/hooks'
import { IconFileImport, IconPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { collectionsQuery } from '../../api/collections.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { SearchField } from '../../components/SearchField.tsx'
import tiles from '../../components/tiles.module.css'
import { type View, ViewToggle } from '../../components/ViewToggle.tsx'
import { UNSORTED } from '../../shared/collections.ts'
import { TagChips } from '../tags/TagChips.tsx'
import { AllCardsTile } from './AllCardsTile.tsx'
import { arrangeCollections, type CollectionSort } from './arrange.ts'
import { CollectionMenu } from './CollectionMenu.tsx'
import { CollectionRows } from './CollectionRows.tsx'
import classes from './CollectionsPage.module.css'
import { CollectionTile } from './CollectionTile.tsx'
import { CreateCollection } from './CreateCollection.tsx'
import { FirstCollection } from './FirstCollection.tsx'
import { ImportDialog } from './ImportDialog.tsx'
import { t } from './messages.tsx'
import { OverTime } from './OverTime.tsx'
import { Shares } from './Shares.tsx'
import { groupCollections } from './shares.ts'

const route = getRouteApi('/collections')
const SORT_OPTIONS: { value: CollectionSort; label: string }[] = [
  { value: 'name', label: t.name },
  { value: 'added', label: t.recentlyAdded },
  { value: 'cards', label: t.numberOfCards },
  { value: 'value', label: t.value },
]

export function CollectionsPage() {
  const { q } = route.useSearch()
  const navigate = route.useNavigate()
  const collections = useQuery(collectionsQuery)
  const [creating, createActions] = useDisclosure(false)
  const [importing, importActions] = useDisclosure(false)
  const [sort, setSort] = useLocalStorage<CollectionSort>({
    key: 'collections-sort',
    defaultValue: 'name',
    getInitialValueInEffect: false,
  })
  const [view, setView] = useLocalStorage<View>({
    key: 'collections-view',
    defaultValue: 'grid',
    getInitialValueInEffect: false,
  })

  const all = collections.data ?? []
  const total = {
    cards: all.reduce((sum, collection) => sum + collection.cards, 0),
    value: all.reduce((sum, collection) => sum + collection.value, 0),
  }
  const isEmpty = total.cards === 0 && !all.some(({ id }) => id !== UNSORTED)
  const shown = arrangeCollections(all, sort, q)
  const groups = groupCollections(all)
  const search = (next: string) => void navigate({ search: { q: next }, replace: true })

  return (
    <AppFrame
      title={t.collections}
      header={
        <>
          <PageTitle>{t.collections}</PageTitle>
          {collections.isSuccess && !isEmpty && (
            <>
              <Button
                visibleFrom="sm"
                variant="default"
                leftSection={<IconFileImport size={18} />}
                onClick={importActions.open}
              >
                {t.importCards}
              </Button>
              <ActionIcon hiddenFrom="sm" aria-label={t.importCards} onClick={importActions.open}>
                <IconFileImport size={21} />
              </ActionIcon>
              <Button className={classes.create} leftSection={<IconPlus size={18} />} onClick={createActions.open}>
                {t.newCollection}
              </Button>
            </>
          )}
        </>
      }
    >
      <div className={classes.page}>
        {collections.isError && <LoadError error={collections.error} onRetry={() => void collections.refetch()} />}
        {collections.isSuccess && isEmpty && (
          <FirstCollection onCreate={createActions.open} onImport={importActions.open} />
        )}
        {collections.isSuccess && !isEmpty && (
          <>
            <div className={classes.toolbar}>
              <SearchField
                className={classes.search}
                label={t.searchCollections}
                placeholder={t.search}
                value={q}
                onChange={search}
              />
              <Select
                className={classes.sort}
                aria-label={t.sortBy}
                allowDeselect={false}
                data={SORT_OPTIONS}
                value={sort}
                onChange={(value) => value && setSort(value as CollectionSort)}
              />
              <ViewToggle view={view} onChange={setView} grid="tiles" rows="list" />
            </div>

            {view === 'grid' ? (
              <ul className={tiles.tiles}>
                <li className={classes.all}>
                  <AllCardsTile collections={all} {...total} />
                </li>
                {shown.map((collection) => (
                  <li key={collection.id} className={tiles.withMenu}>
                    <CollectionTile collection={collection} />
                    <CollectionMenu collection={collection} className={tiles.menu} />
                  </li>
                ))}
              </ul>
            ) : (
              <CollectionRows collections={shown} total={total} />
            )}
            {shown.length === 0 && q && (
              <div className={classes.noMatch}>
                <Text>{t.noCollectionFound(q)}</Text>
                <Button variant="default" onClick={() => search('')}>
                  {t.showAllCollections}
                </Button>
              </div>
            )}

            <TagChips />

            {total.cards > 0 && (
              <div className={classes.panels}>
                {groups.flatMap(({ ids }) => ids).length > 1 && (
                  <section aria-labelledby="shares" className={classes.panel}>
                    <Title order={2} size="h4" mb="md" id="shares">
                      {t.shares}
                    </Title>
                    <Shares collections={all} groups={groups} total={total} />
                  </section>
                )}
                <section aria-labelledby="over-time" className={classes.panel}>
                  <OverTime
                    title={
                      <Title order={2} size="h4" id="over-time">
                        {t.overTime}
                      </Title>
                    }
                    height={220}
                  />
                </section>
              </div>
            )}
          </>
        )}
      </div>
      <CreateCollection
        opened={creating}
        onClose={createActions.close}
        collections={all}
        onCreated={({ id }) =>
          void navigate({ to: '/collections/$collectionId', params: { collectionId: String(id) }, search: {} })
        }
      />
      <ImportDialog opened={importing} onClose={importActions.close} />
    </AppFrame>
  )
}
