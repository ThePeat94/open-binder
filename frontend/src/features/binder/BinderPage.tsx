import { ActionIcon, Button, Stack, Switch, Text } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { binderQuery, useSetUpBinder } from '../../api/binder.ts'
import { collectionsQuery } from '../../api/collections.ts'
import { LoadError } from '../../components/LoadError.tsx'
import { collectionName, describeCopyShort, formatCards, formatPrice } from '../../format.ts'
import type { Binder, BinderSettings } from '../../shared/collections.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { describeGroup, markColor } from '../collections/describeGroup.ts'
import { groupEntries, type ListedEntry } from '../collections/groups.ts'
import { BinderFrame } from './BinderFrame.tsx'
import { BinderView, type Group, type PocketCard } from './BinderView.tsx'
import { t } from './messages.ts'
import { OrderSetup } from './OrderSetup.tsx'
import { PocketSetup } from './PocketSetup.tsx'
import classes from './Setup.module.css'

const route = getRouteApi('/collections/$collectionId/binder')

export function BinderPage() {
  const { collectionId } = route.useParams()
  const id = Number(collectionId)
  const collections = useQuery(collectionsQuery)
  const collection = collections.data?.find((candidate) => candidate.id === id)
  const binder = useQuery(binderQuery(id))
  const setUp = useSetUpBinder(id)
  const settings: BinderSettings | undefined = setUp.isPending ? setUp.variables : binder.data
  const groups = useMemo(
    () => (binder.data ? toGroups(binder.data, settings?.eachCopy ?? false) : []),
    [binder.data, settings?.eachCopy],
  )
  const { selectedId, open, panel } = useCardPanel(binder.data?.entries.map((entry) => entry.cardId) ?? [], {
    collectionId: id,
  })

  const error = collections.error ?? binder.error
  const change = (patch: Partial<BinderSettings>) => settings && setUp.mutate({ ...settings, ...patch })
  return (
    <BinderFrame
      name={collection && collectionName(collection)}
      back={
        <ActionIcon
          aria-label={t.back}
          renderRoot={(props) => <Link {...props} to="/collections/$collectionId" params={{ collectionId }} />}
        >
          <IconArrowLeft size={22} />
        </ActionIcon>
      }
      panel={panel}
      setup={
        settings && (
          <>
            <PocketSetup pockets={settings} onChange={change} />
            <OrderSetup order={settings.order} onChange={(order) => change({ order })} />
            <div className={classes.switches}>
              <Switch
                label={t.newPages}
                description={t.newPagesHint}
                checked={settings.newPages}
                onChange={(event) => change({ newPages: event.currentTarget.checked })}
              />
              <Switch
                label={t.eachCopy}
                description={t.eachCopyHint}
                checked={settings.eachCopy}
                onChange={(event) => change({ eachCopy: event.currentTarget.checked })}
              />
            </div>
          </>
        )
      }
    >
      {collections.isSuccess && !collection ? (
        <Stack p="lg" align="start">
          <Text>{t.collectionGone}</Text>
          <Button component={Link} to="/collections">
            {t.toCollections}
          </Button>
        </Stack>
      ) : error ? (
        <LoadError error={error} onRetry={() => void Promise.all([collections.refetch(), binder.refetch()])} />
      ) : (
        collection &&
        settings &&
        binder.data && (
          <BinderView
            name={collectionName(collection)}
            color={collection.color}
            facts={
              collection.cards === 0
                ? [t.empty]
                : [`${formatCards(collection.cards)}, ${formatPrice(collection.value)}`]
            }
            groups={groups}
            columns={settings.columns}
            rows={settings.rows}
            newPages={settings.newPages}
            placeKey={`binder-page-${id}`}
            selectedId={selectedId}
            onOpen={open}
          />
        )
      )}
    </BinderFrame>
  )
}

function toGroups({ order, entries }: Binder, eachCopy: boolean): Group[] {
  const by = order[0]?.by ?? 'name'
  return groupEntries([{ groups: {}, entries }]).map((group) => ({
    label: describeGroup(by, group),
    color: markColor(by, group.key ?? ''),
    cards: group.entries.flatMap((entry) =>
      eachCopy ? Array<PocketCard>(entry.quantity).fill(toPocket(entry, 1)) : toPocket(entry, entry.quantity),
    ),
  }))
}

const toPocket = (entry: ListedEntry, count: number): PocketCard => ({
  card: entry.card,
  count,
  note: describeCopyShort(entry, { unusualOnly: true }),
  isFoil: entry.finish !== 'nonfoil',
})
