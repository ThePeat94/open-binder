import { ActionIcon } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { cardsOfSetQuery, entriesOfSetQuery } from '../../api/binder.ts'
import { setsQuery } from '../../api/cards.ts'
import { LoadError } from '../../components/LoadError.tsx'
import { useStored } from '../../useStored.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { BinderFrame } from './BinderFrame.tsx'
import { BinderView } from './BinderView.tsx'
import { t } from './messages.ts'
import { type PocketCount, PocketSetup } from './PocketSetup.tsx'
import { fillGaps, toPockets } from './pockets.ts'
import { SheetSetup } from './SheetSetup.tsx'

const route = getRouteApi('/sets/$code/binder')

/** Every card of a set has its pocket, so the gaps show what is missing. */
export function SetBinderPage() {
  const { code } = route.useParams()
  const sets = useQuery(setsQuery)
  const set = sets.data?.find((candidate) => candidate.code === code)
  const cards = useQuery(cardsOfSetQuery(code))
  const entries = useQuery(entriesOfSetQuery(code))
  const [pockets, setPockets] = useStored<PocketCount & { sheets?: number }>('set-binder-pockets', {
    columns: 3,
    rows: 3,
  })
  const groups = useMemo(() => {
    const all = (cards.data ?? []).map((card) => ({ card, isMissing: true }))
    const places = new Map(all.map(({ card }, index) => [card.id, index + 1]))
    const owned = toPockets(entries.data ?? [], false)
    const gapAt = (place: number) => all[place - 1] ?? { code, place }
    return [{ key: code, label: '', cards: fillGaps(owned, all.length, (id) => places.get(id), gapAt) }]
  }, [code, cards.data, entries.data])
  const { selectedId, open, panel } = useCardPanel(cards.data?.map((card) => card.id) ?? [])

  const error = sets.error ?? cards.error ?? entries.error
  return (
    <BinderFrame
      name={set?.name}
      back={
        <ActionIcon aria-label={t.back} renderRoot={(props) => <Link {...props} to="/sets/$code" params={{ code }} />}>
          <IconArrowLeft size={22} />
        </ActionIcon>
      }
      panel={panel}
      setup={
        <>
          <PocketSetup pockets={pockets} onChange={(chosen) => setPockets({ ...pockets, ...chosen })} />
          <SheetSetup
            sheets={pockets.sheets ?? 0}
            pocketsPerPage={pockets.columns * pockets.rows}
            onChange={(sheets) => setPockets({ ...pockets, sheets })}
          />
        </>
      }
    >
      {error ? (
        <LoadError
          error={error}
          onRetry={() => void Promise.all([sets, cards, entries].map((query) => query.refetch()))}
        />
      ) : (
        set &&
        cards.data &&
        entries.data && (
          <BinderView
            name={set.name}
            color="gray"
            facts={[t.progress(set.owned, set.cards)]}
            groups={groups}
            columns={pockets.columns}
            rows={pockets.rows}
            sheets={pockets.sheets ?? 0}
            newPages={false}
            placeKey={`set-binder-page-${code}`}
            selectedId={selectedId}
            onOpen={open}
          />
        )
      )}
    </BinderFrame>
  )
}
