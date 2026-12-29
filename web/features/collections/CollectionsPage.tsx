import { ActionIcon, Button, Select, Text, TextInput, Title, Tooltip } from '@mantine/core'
import { useDisclosure, useLocalStorage } from '@mantine/hooks'
import { IconFileImport, IconLayoutGrid, IconList, IconPlus, IconSearch } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { UNSORTED } from '../../../shared/collections.ts'
import { collectionsQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import tiles from '../../components/tiles.module.css'
import { useIsWide } from '../../useIsWide.ts'
import { ValueHistory } from '../prices/ValueHistory.tsx'
import { TagChips } from '../tags/TagChips.tsx'
import { AllCardsTile } from './AllCardsTile.tsx'
import { arrangeCollections, type CollectionSort } from './arrange.ts'
import { CollectionMenu } from './CollectionMenu.tsx'
import { CollectionRows } from './CollectionRows.tsx'
import classes from './CollectionsPage.module.css'
import { CollectionTile } from './CollectionTile.tsx'
import { CreateCollection } from './CreateCollection.tsx'
import { ImportDialog } from './ImportDialog.tsx'
import { t } from './messages.tsx'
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
  const isWide = useIsWide()
  const collections = useQuery(collectionsQuery)
  const [creating, createActions] = useDisclosure(false)
  const [importing, importActions] = useDisclosure(false)
  const [sort, setSort] = useLocalStorage<CollectionSort>({
    key: 'collections-sort',
    defaultValue: 'name',
    getInitialValueInEffect: false,
  })
  const [view, setView] = useLocalStorage<'tiles' | 'list'>({
    key: 'collections-view',
    defaultValue: 'tiles',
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
  const [viewLabel, ViewIcon] = view === 'tiles' ? [t.showAsList, IconList] : [t.showAsTiles, IconLayoutGrid]

  const actions = (
    <div className={classes.actions}>
      <Button leftSection={<IconPlus size={18} />} onClick={createActions.open}>
        {t.newCollection}
      </Button>
      <Button variant="default" leftSection={<IconFileImport size={18} />} onClick={importActions.open}>
        {t.importCards}
      </Button>
    </div>
  )

  return (
    <AppFrame
      header={
        <>
          <PageTitle>{t.collections}</PageTitle>
          {isWide && collections.isSuccess && !isEmpty && actions}
        </>
      }
    >
      <div className={classes.page}>
        {collections.isError && <LoadError error={collections.error} onRetry={() => void collections.refetch()} />}
        {collections.isSuccess && isEmpty && (
          <div className={classes.empty}>
            <Text mb="lg">{t.nothingOwned}</Text>
            {actions}
          </div>
        )}
        {collections.isSuccess && !isEmpty && (
          <>
            {!isWide && actions}
            <div className={classes.toolbar}>
              <TextInput
                className={classes.search}
                type="search"
                aria-label={t.searchCollections}
                placeholder={t.search}
                leftSection={<IconSearch size={17} />}
                value={q}
                onChange={(event) => search(event.currentTarget.value)}
              />
              <Select
                className={classes.sort}
                aria-label={t.sortBy}
                allowDeselect={false}
                data={SORT_OPTIONS}
                value={sort}
                onChange={(value) => value && setSort(value as CollectionSort)}
              />
              <Tooltip label={viewLabel}>
                <ActionIcon aria-label={viewLabel} onClick={() => setView(view === 'tiles' ? 'list' : 'tiles')}>
                  <ViewIcon size={22} />
                </ActionIcon>
              </Tooltip>
            </div>

            {view === 'tiles' ? (
              <ul className={tiles.tiles}>
                <li className={classes.all}>
                  <AllCardsTile collections={all} {...total} />
                </li>
                {shown.map((collection) => (
                  <li key={collection.id} className={classes.tile}>
                    <CollectionTile collection={collection} />
                    <CollectionMenu collection={collection} className={classes.menu} />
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
                <section aria-labelledby="value" className={classes.panel}>
                  <Title order={2} size="h4" mb="md" id="value">
                    {t.valueOverTime}
                  </Title>
                  <ValueHistory height={220} />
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
