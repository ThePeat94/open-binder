import { ActionIcon, SegmentedControl, Text } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import type { CardSummary } from '../../../shared/api.ts'
import { useAddEntry } from '../../api/collections.ts'
import { cardsQuery, setsQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { LoadMore } from '../../components/LoadMore.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { useAddDefaults } from '../card/useAddDefaults.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { CardGrid } from '../search/CardGrid.tsx'
import classes from './SetPage.module.css'
import { SetProgress } from './SetProgress.tsx'

const route = getRouteApi('/sets/$code')
const OWNERSHIP = { all: '', owned: ' is:owned', missing: ' -is:owned' }

export function SetPage() {
  const { code } = route.useParams()
  const { show } = route.useSearch()
  const navigate = route.useNavigate()
  const set = useQuery(setsQuery).data?.find((candidate) => candidate.code === code)
  const results = useInfiniteQuery(
    cardsQuery({ q: `s=${code} include:extras${OWNERSHIP[show]}`, sort: 'number', desc: false, prints: true }),
  )
  const cards = results.data?.pages.flatMap((page) => page.cards) ?? []
  const { selectedId, open, panel } = useCardPanel(cards.map((card) => card.id))

  return (
    <AppFrame
      header={<PageTitle back={{ to: '/sets', label: 'Zu allen Sets' }}>{set?.name ?? code.toUpperCase()}</PageTitle>}
      aside={panel}
    >
      {results.isError ? (
        <LoadError error={results.error} onRetry={() => void results.refetch()} />
      ) : (
        <>
          <div className={classes.toolbar}>
            {set && <SetProgress set={set} />}
            <SegmentedControl
              aria-label="Karten zeigen"
              value={show}
              onChange={(value) =>
                void navigate({
                  search: (previous) => ({ ...previous, show: value as keyof typeof OWNERSHIP }),
                  replace: true,
                })
              }
              data={[
                { value: 'all', label: 'Alle' },
                { value: 'owned', label: 'Hab ich' },
                { value: 'missing', label: 'Fehlt mir' },
              ]}
            />
          </div>
          {results.isSuccess && cards.length === 0 && (
            <Text>
              {show === 'owned' ? 'Aus diesem Set hast du noch keine Karte.' : 'Hier fehlt dir keine Karte mehr.'}
            </Text>
          )}
          <CardGrid
            items={cards.map((card) => ({
              key: card.id,
              card,
              count: card.owned,
              note: `#${card.collectorNumber}`,
              dimmed: show === 'all' && card.owned === 0,
              action: <QuickAdd card={card} />,
            }))}
            selectedId={selectedId}
            onSelect={open}
          />
          <LoadMore results={results} />
        </>
      )}
    </AppFrame>
  )
}

function QuickAdd({ card }: { card: CardSummary }) {
  const [defaults] = useAddDefaults()
  const addEntry = useAddEntry(card.name)
  return (
    <ActionIcon
      variant="default"
      radius="xl"
      loading={addEntry.isPending}
      aria-label={`${card.name} hinzufügen`}
      onClick={() => addEntry.mutate({ ...defaults, finish: card.finishes[0], cardId: card.id })}
    >
      <IconPlus size={18} />
    </ActionIcon>
  )
}
