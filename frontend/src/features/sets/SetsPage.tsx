import { Button, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useDeferredValue } from 'react'
import { setsQuery } from '../../api/cards.ts'
import { useImport } from '../../api/job.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { CardsTabs } from '../../components/CardsTabs.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { SearchField } from '../../components/SearchField.tsx'
import tiles from '../../components/tiles.module.css'
import { formatCards } from '../../format.ts'
import { ImportScreen } from '../import/ImportScreen.tsx'
import { t } from './messages.ts'
import { ReleaseTile } from './ReleaseTile.tsx'
import { findReleases, groupReleases, listStarted, type Release } from './releases.ts'
import { SetLinks } from './SetLinks.tsx'
import classes from './SetsPage.module.css'

const route = getRouteApi('/sets')
const FEW = 8

export function SetsPage() {
  const { q, all } = route.useSearch()
  const navigate = route.useNavigate()
  const { data = [], error, isSuccess, refetch } = useQuery(setsQuery)
  const search = useDeferredValue(q)
  const cardImport = useImport()

  const found = findReleases(groupReleases(data), search)
  const started = listStarted(found)
  const others = found.filter(({ owned }) => owned === 0)
  const shownStarted = all || search ? started : started.slice(0, FEW)

  if (cardImport.status?.cards === 0) {
    return (
      <AppFrame header={null}>
        <ImportScreen status={cardImport.status} onStart={cardImport.start} />
      </AppFrame>
    )
  }

  return (
    <AppFrame title={t.sets} header={<PageTitle>{t.sets}</PageTitle>}>
      <CardsTabs value="/sets" />
      <div className={classes.page}>
        <SearchField
          className={classes.search}
          label={t.searchSets}
          placeholder={t.nameOrCode}
          value={q}
          onChange={(next) => void navigate({ search: (previous) => ({ ...previous, q: next }), replace: true })}
        />
        {error && <LoadError error={error} onRetry={() => void refetch()} />}
        {isSuccess && found.length === 0 && <Text>{t.noSetFound}</Text>}
        {started.length > 0 && (
          <section>
            <Title order={2} size="h3">
              {t.started}
            </Title>
            <Text c="dimmed" mb="sm">
              {t.mostCardsFirst}
            </Text>
            <ul className={tiles.tiles} style={{ '--phone-columns': 1 }}>
              {shownStarted.map((release) => (
                <li key={release.main.code}>
                  <ReleaseTile release={release} />
                </li>
              ))}
            </ul>
            {started.length > shownStarted.length && (
              <Button
                variant="default"
                mt="md"
                onClick={() =>
                  void navigate({
                    search: (previous) => ({ ...previous, all: true }),
                    replace: true,
                    resetScroll: false,
                  })
                }
              >
                {t.showAllStarted(started.length)}
              </Button>
            )}
          </section>
        )}
        {others.length > 0 && (
          <section>
            <Title order={2} size="h3">
              {started.length ? t.otherSets : t.allSets}
            </Title>
            {[...Map.groupBy(others, ({ main }) => main.release.releasedAt.slice(0, 4))].map(([year, releases]) => (
              <section key={year} className={classes.year}>
                <Title order={3} size="h5">
                  {year}
                </Title>
                <ul className={classes.list}>
                  {releases.map((release) => (
                    <ReleaseRow key={release.main.code} release={release} />
                  ))}
                </ul>
              </section>
            ))}
          </section>
        )}
      </div>
    </AppFrame>
  )
}

const ReleaseRow = ({ release: { name, main, others, hits } }: { release: Release }) => (
  <li>
    <Link className={classes.row} to="/sets/$code" params={{ code: main.code }}>
      <span className={classes.name}>{name}</span>
      <span className={classes.code}>{main.code.toUpperCase()}</span>
      <span className={`${classes.cards} numbers`}>{formatCards(main.cards)}</span>
    </Link>
    {others.length > 0 && (
      <div className={classes.others}>
        <SetLinks sets={others} hits={hits} />
      </div>
    )}
  </li>
)
