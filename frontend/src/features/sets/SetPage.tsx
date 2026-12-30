import { Button, SegmentedControl, Stack, Text } from '@mantine/core'
import { IconNotebook } from '@tabler/icons-react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { cardsQuery, setsQuery } from '../../api/cards.ts'
import { AddButton } from '../../components/AddButton.tsx'
import { AppFrame } from '../../components/AppFrame.tsx'
import { CardGrid } from '../../components/CardGrid.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { LoadMore } from '../../components/LoadMore.tsx'
import { formatCount, fullName } from '../../format.ts'
import { AddTarget } from '../card/AddTarget.tsx'
import { useAddCard } from '../card/useAddCard.ts'
import { useCardPanel } from '../card/useCardPanel.tsx'
import { t } from './messages.ts'
import { SetHeading } from './SetHeading.tsx'
import { SetLinks } from './SetLinks.tsx'
import classes from './SetPage.module.css'

const route = getRouteApi('/sets/$code')
const OWNERSHIP = { all: '', owned: ' is:owned', missing: ' -is:owned' }
type Show = keyof typeof OWNERSHIP

export function SetPage() {
  const { code } = route.useParams()
  const { show } = route.useSearch()
  const navigate = route.useNavigate()
  const sets = useQuery(setsQuery)
  const set = sets.data?.find((candidate) => candidate.code === code)
  const siblings = sets.data?.filter(({ release }) => release.code === set?.release.code) ?? []
  const results = useInfiniteQuery(
    cardsQuery({ q: `s=${code} include:extras${OWNERSHIP[show]}`, sort: 'number', desc: false, prints: true }),
  )
  const cards = results.data?.pages.flatMap((page) => page.cards) ?? []
  const { add } = useAddCard()
  const { selectedId, open, panel } = useCardPanel(cards.map((card) => card.id))
  const showOnly = (next: Show) =>
    void navigate({ search: (previous) => ({ ...previous, show: next }), replace: true, resetScroll: false })

  if (sets.isSuccess && !set) {
    return (
      <AppFrame>
        <Stack align="start">
          <Text>{t.unknownSet(code.toUpperCase())}</Text>
          <Button component={Link} to="/sets">
            {t.backToSets}
          </Button>
        </Stack>
      </AppFrame>
    )
  }
  const error = sets.error ?? results.error
  return (
    <AppFrame title={set?.name} aside={panel}>
      <div className={classes.page}>
        {set && <SetHeading set={set} />}
        {set && siblings.length > 1 && (
          <nav aria-label={t.setsOf(set.release.name)}>
            <SetLinks sets={siblings} named />
          </nav>
        )}
        {error ? (
          <LoadError error={error} onRetry={() => void Promise.all([sets.refetch(), results.refetch()])} />
        ) : (
          set && (
            <>
              <div className={classes.toolbar}>
                <SegmentedControl
                  aria-label={t.showCards}
                  value={show}
                  onChange={(value) => showOnly(value as Show)}
                  data={[
                    { value: 'all', label: t.all },
                    { value: 'owned', label: `${t.owned} (${formatCount(set.owned)})` },
                    { value: 'missing', label: `${t.missing} (${formatCount(set.cards - set.owned)})` },
                  ]}
                />
                <Button
                  variant="default"
                  leftSection={<IconNotebook size={19} />}
                  renderRoot={(props) => <Link {...props} to="/sets/$code/binder" params={{ code }} />}
                >
                  {t.binder}
                </Button>
                <AddTarget />
              </div>
              {results.isSuccess && cards.length === 0 && (
                <Stack align="start" gap="sm">
                  <Text>{show === 'owned' ? t.noneOwned : t.noneMissing}</Text>
                  <Button variant="default" onClick={() => showOnly('all')}>
                    {t.showAll}
                  </Button>
                </Stack>
              )}
              <CardGrid
                items={cards.map((card) => ({
                  key: card.id,
                  card,
                  count: card.owned,
                  note: `#${card.collectorNumber}`,
                  isMissing: show === 'all' && card.owned === 0,
                  action: <AddButton label={t.add(fullName(card))} onClick={() => add(card)} />,
                }))}
                selectedId={selectedId}
                onSelect={open}
              />
              <LoadMore results={results} />
            </>
          )
        )}
      </div>
    </AppFrame>
  )
}
