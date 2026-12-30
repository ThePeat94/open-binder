import { ActionIcon } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { cardsOfSetQuery } from '../../api/binder.ts'
import { setsQuery } from '../../api/cards.ts'
import { LoadError } from '../../components/LoadError.tsx'
import { useStored } from '../../useStored.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { BinderFrame } from './BinderFrame.tsx'
import { BinderView } from './BinderView.tsx'
import { t } from './messages.ts'
import { type PocketCount, PocketSetup } from './PocketSetup.tsx'

const route = getRouteApi('/sets/$code/binder')

/** Every card of a set has its pocket, so the gaps show what is missing. */
export function SetBinderPage() {
  const { code } = route.useParams()
  const sets = useQuery(setsQuery)
  const set = sets.data?.find((candidate) => candidate.code === code)
  const cards = useQuery(cardsOfSetQuery(code))
  const [pockets, setPockets] = useStored<PocketCount>('set-binder-pockets', { columns: 3, rows: 3 })
  const groups = useMemo(
    () => [
      {
        label: '',
        cards: (cards.data ?? []).map((card) => ({ card, count: card.owned, isMissing: card.owned === 0 })),
      },
    ],
    [cards.data],
  )
  const { selectedId, open, panel } = useCardPanel(cards.data?.map((card) => card.id) ?? [])

  const error = sets.error ?? cards.error
  return (
    <BinderFrame
      name={set?.name}
      back={
        <ActionIcon aria-label={t.back} renderRoot={(props) => <Link {...props} to="/sets/$code" params={{ code }} />}>
          <IconArrowLeft size={22} />
        </ActionIcon>
      }
      panel={panel}
      setup={<PocketSetup pockets={pockets} onChange={setPockets} />}
    >
      {error ? (
        <LoadError error={error} onRetry={() => void Promise.all([sets.refetch(), cards.refetch()])} />
      ) : (
        set &&
        cards.data && (
          <BinderView
            name={set.name}
            color="gray"
            facts={[t.progress(set.owned, set.cards)]}
            groups={groups}
            {...pockets}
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
