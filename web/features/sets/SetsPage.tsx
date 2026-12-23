import { SegmentedControl, Text, TextInput } from '@mantine/core'
import { IconSearch } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useDeferredValue } from 'react'
import type { SetInfo } from '../../../shared/api.ts'
import { setsQuery } from '../../api/queries.ts'
import { AppFrame } from '../../components/AppFrame.tsx'
import { LoadError } from '../../components/LoadError.tsx'
import { PageTitle } from '../../components/PageTitle.tsx'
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
    <AppFrame header={<PageTitle>Sets</PageTitle>}>
      <div className={classes.page}>
        <div className={classes.toolbar}>
          <TextInput
            aria-label="Set suchen"
            placeholder="Name oder Kürzel"
            leftSection={<IconSearch size={16} />}
            value={q}
            onChange={(event) => {
              const next = event.currentTarget.value
              void navigate({ search: (previous) => ({ ...previous, q: next }), replace: true })
            }}
          />
          {started.length > 0 && (
            <SegmentedControl
              aria-label="Welche Sets"
              value={showAll ? 'all' : 'started'}
              onChange={(value) => void navigate({ search: { q: '', all: value === 'all' }, replace: true })}
              data={[
                { value: 'started', label: 'Angefangen' },
                { value: 'all', label: 'Alle' },
              ]}
            />
          )}
        </div>
        {sets.isError && <LoadError error={sets.error} onRetry={() => void sets.refetch()} />}
        {sets.isSuccess && visible.length === 0 && <Text>Kein Set gefunden.</Text>}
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
        <span className={`${classes.meta} mono`}>
          {set.code.toUpperCase()} {set.releasedAt.slice(0, 4)}
        </span>
        <SetProgress set={set} />
      </Link>
    </li>
  )
}
