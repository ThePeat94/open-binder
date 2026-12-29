import { SegmentedControl, Text, TextInput } from '@mantine/core'
import { IconSearch } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useDeferredValue } from 'react'
import type { SetInfo } from '../../../shared/api.ts'
import { setsQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { CardsTabs } from '../../components/CardsTabs.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
import { t } from './messages.ts'
import { SetProgress } from './SetProgress.tsx'
import classes from './SetsPage.module.css'

const route = getRouteApi('/sets')

export function SetsPage() {
  const { q, all } = route.useSearch()
  const navigate = route.useNavigate()
  const sets = useQuery(setsQuery)
  const term = useDeferredValue(q.trim().toLowerCase())

  const started = sets.data?.filter((set) => set.owned > 0) ?? []
  const showAll = all || started.length === 0 || term !== ''
  const visible = (showAll ? (sets.data ?? []) : started).filter(
    (set) => set.name.toLowerCase().includes(term) || set.code === term,
  )

  return (
    <AppFrame header={<PageTitle>{t.sets}</PageTitle>}>
      <CardsTabs value="/sets" />
      <div className={classes.page}>
        <div className={classes.toolbar}>
          <TextInput
            aria-label={t.searchSets}
            placeholder={t.nameOrCode}
            leftSection={<IconSearch size={16} />}
            value={q}
            onChange={(event) => {
              const next = event.currentTarget.value
              void navigate({ search: (previous) => ({ ...previous, q: next }), replace: true })
            }}
          />
          {started.length > 0 && (
            <SegmentedControl
              aria-label={t.whichSets}
              value={showAll ? 'all' : 'started'}
              onChange={(value) => void navigate({ search: { q: '', all: value === 'all' }, replace: true })}
              data={[
                { value: 'started', label: t.started },
                { value: 'all', label: t.all },
              ]}
            />
          )}
        </div>
        {sets.isError && <LoadError error={sets.error} onRetry={() => void sets.refetch()} />}
        {sets.isSuccess && visible.length === 0 && <Text>{t.noSetFound}</Text>}
        <ul className={classes.list}>
          {visible.map((set) => (
            <SetRow key={set.code} set={set} />
          ))}
        </ul>
      </div>
    </AppFrame>
  )
}

function SetRow({ set }: { set: SetInfo }) {
  return (
    <li className={classes.item}>
      <Link className={classes.row} to="/sets/$code" params={{ code: set.code }}>
        <span className={classes.name}>{set.name}</span>
        <span className={`${classes.meta} numbers`}>
          {set.code.toUpperCase()} {set.releasedAt.slice(0, 4)}
        </span>
        <SetProgress set={set} />
      </Link>
    </li>
  )
}
