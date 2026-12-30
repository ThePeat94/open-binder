import { ActionIcon, Button, Stack, Switch, Text } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { binderQuery, partOfSetQuery, partWith, placeInPart, useSetUpBinder } from '../../api/binder.ts'
import { collectionsQuery } from '../../api/collections.ts'
import { LoadError } from '../../components/LoadError.tsx'
import { collectionName, formatCards, formatPrice } from '../../format.ts'
import type { CardSummary } from '../../shared/api.ts'
import type { Binder, BinderSettings } from '../../shared/collections.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { BinderFrame } from './BinderFrame.tsx'
import { BinderView } from './BinderView.tsx'
import { addGaps, type EntryGroup, toGroups } from './layout.ts'
import { t } from './messages.ts'
import { OrderSetup } from './OrderSetup.tsx'
import { PocketSetup } from './PocketSetup.tsx'
import { cardIn, isByNumber, type UnknownGap } from './pockets.ts'
import classes from './Setup.module.css'
import { SheetSetup } from './SheetSetup.tsx'

/** Up to this many sheets a binder also has the pages on which every card is missing. */
const MAX_FULL_SHEETS = 30
const isFull = (sheets: number) => sheets > 0 && sheets <= MAX_FULL_SHEETS

const route = getRouteApi('/collections/$collectionId/binder')

export function BinderPage() {
  const { collectionId } = route.useParams()
  const { at } = route.useSearch()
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
  const { withGaps, loadGaps } = useGaps(groups, binder.data, settings)
  const { selectedId, open, panel } = useCardPanel(
    withGaps.flatMap(({ cards }) => cards.flatMap((pocket) => cardIn(pocket)?.card.id ?? [])),
    { collectionId: id },
  )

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
            <SheetSetup
              sheets={settings.sheets}
              pocketsPerPage={settings.columns * settings.rows}
              hint={
                settings.sheets === 0
                  ? t.placeHint
                  : settings.sheets > MAX_FULL_SHEETS && !settings.emptyPages && settings.gaps
                    ? t.thickHint(MAX_FULL_SHEETS)
                    : undefined
              }
              onChange={(sheets) =>
                change({
                  sheets,
                  // The user can still decide otherwise, and that stays until the binder gets another kind of size.
                  ...(isFull(sheets) !== isFull(settings.sheets) && { emptyPages: isFull(sheets) }),
                })
              }
            />
            <OrderSetup order={settings.order} onChange={(order) => change({ order })} />
            <div className={classes.switches}>
              <Switch
                label={t.newPages}
                description={t.newPagesHint}
                checked={settings.newPages}
                onChange={(event) => change({ newPages: event.currentTarget.checked })}
              />
              {isByNumber(settings.order) && (
                <Switch
                  label={t.gaps}
                  description={t.gapsHint}
                  checked={settings.gaps}
                  onChange={(event) => change({ gaps: event.currentTarget.checked })}
                />
              )}
              {isByNumber(settings.order) && settings.gaps && (
                <Switch
                  label={t.emptyPages}
                  description={t.emptyPagesHint}
                  checked={settings.emptyPages}
                  onChange={(event) => change({ emptyPages: event.currentTarget.checked })}
                />
              )}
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
            groups={withGaps}
            onNear={loadGaps}
            columns={settings.columns}
            rows={settings.rows}
            sheets={settings.sheets}
            newPages={settings.newPages}
            placeKey={`binder-page-${id}`}
            selectedId={selectedId}
            wantedId={at}
            onOpen={open}
          />
        )
      )}
    </BinderFrame>
  )
}

const NO_GAPS = { columns: 1, rows: 1, gaps: false, emptyPages: false }

/** The missing cards are only loaded when their pages are near, because a collection can have cards from many sets. */
function useGaps(groups: EntryGroup[], binder: Binder | undefined, settings: BinderSettings | undefined) {
  const [wanted, setWanted] = useState<string[]>([])
  const parts = useQueries({
    queries: wanted.map((key) => {
      const [code = '', part] = key.split(':')
      return partOfSetQuery(code, Number(part))
    }),
    combine: byPart,
  })
  const { columns, rows, gaps, emptyPages } = settings ?? NO_GAPS
  const withGaps = useMemo(() => {
    if (!binder) return groups
    const cardAt = (gap: UnknownGap) => parts[toKey(gap)]?.[placeInPart(gap.place)]
    return addGaps(groups, binder, { columns, rows, gaps, emptyPages }, cardAt)
  }, [groups, binder, columns, rows, gaps, emptyPages, parts])
  const loadGaps = (gaps: UnknownGap[]) => {
    const added = [...new Set(gaps.map(toKey))].filter((key) => !wanted.includes(key))
    if (added.length) setWanted([...wanted, ...added])
  }
  return { withGaps, loadGaps }
}

const toKey = ({ code, place }: UnknownGap) => `${code}:${partWith(place)}`
const byPart = (results: { data?: { code: string; part: number; cards: CardSummary[] } | undefined }[]) =>
  Object.fromEntries(results.flatMap(({ data }) => (data ? [[`${data.code}:${data.part}`, data.cards]] : [])))
