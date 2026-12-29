import { SegmentedControl, Text } from '@mantine/core'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { cardsQuery, setsQuery } from '../../api/queries.ts'
import { AddButton } from '../../components/AddButton.tsx'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { LoadMore } from '../../components/LoadMore.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { useAddCard } from '../card/useAddCard.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { CardGrid } from '../search/CardGrid.tsx'
import { t } from './messages.ts'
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
  const { add } = useAddCard()
  const { selectedId, open, panel } = useCardPanel(cards.map((card) => card.id))

  return (
    <AppFrame
      header={<PageTitle back={{ to: '/sets', label: t.backToSets }}>{set?.name ?? code.toUpperCase()}</PageTitle>}
      aside={panel}
    >
      {results.isError ? (
        <LoadError error={results.error} onRetry={() => void results.refetch()} />
      ) : (
        <>
          <div className={classes.toolbar}>
            {set && <SetProgress set={set} />}
            <SegmentedControl
              aria-label={t.showCards}
              value={show}
              onChange={(value) =>
                void navigate({
                  search: (previous) => ({ ...previous, show: value as keyof typeof OWNERSHIP }),
                  replace: true,
                })
              }
              data={[
                { value: 'all', label: t.all },
                { value: 'owned', label: t.owned },
                { value: 'missing', label: t.missing },
              ]}
            />
          </div>
          {results.isSuccess && cards.length === 0 && <Text>{show === 'owned' ? t.noneOwned : t.noneMissing}</Text>}
          <CardGrid
            items={cards.map((card) => ({
              key: card.id,
              card,
              count: card.owned,
              note: `#${card.collectorNumber}`,
              dimmed: show === 'all' && card.owned === 0,
              action: <AddButton label={t.add(card.name)} onClick={() => add(card)} />,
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
