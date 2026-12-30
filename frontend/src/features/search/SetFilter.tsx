import { MultiSelect } from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { setsQuery } from '../../api/cards.ts'
import { ownSetsQuery } from '../../api/entries.ts'
import { formatCount } from '../../format.ts'
import classes from './FilterPanel.module.css'
import { choose, readSets, writeSets } from './filters.ts'
import { ListFilter } from './ListFilter.tsx'
import { t } from './messages.ts'

/** The search over all cards knows a thousand sets. */
const SHOWN_AT_ONCE = 60

type Props = {
  query: string
  onQueryChange: (query: string) => void
  /** Offers only the sets that are left with the other filters. */
  within: { collection: number | undefined } | undefined
}

export function SetFilter({ query, onQueryChange, within }: Props) {
  const id = useId()
  const { data: sets = [] } = useQuery(setsQuery)
  const codes = sets.map(({ code }) => code)
  const own = ownSetsQuery({ collection: within?.collection, q: writeSets(query, [], false, codes) })
  const { data: cards = {} } = useQuery({ ...own, enabled: !!within })
  const chosen = readSets(query)
  const selected = chosen.map(({ value }) => value)
  const offered = within ? sets.filter(({ code }) => cards[code] || selected.includes(code)) : sets
  return (
    <ListFilter
      kind="set"
      label={t.set}
      fieldId={id}
      query={query}
      onQueryChange={onQueryChange}
      value={chosen}
      write={(query, sets, isWithout) => writeSets(query, sets, isWithout, codes)}
    >
      {(change, isWithout) => (
        <MultiSelect
          id={id}
          aria-label={t.set}
          placeholder={selected.length ? undefined : isWithout ? t.choose : t.allSets}
          searchable
          {...(!within && { limit: SHOWN_AT_ONCE })}
          nothingFoundMessage={t.noSetFound}
          data={offered.map((set) => ({ value: set.code, label: `${set.name} (${set.code.toUpperCase()})` }))}
          {...(within && {
            maxDropdownHeight: 320,
            renderOption: ({ option, checked }) => (
              <span className={classes.set}>
                {checked && <IconCheck size={16} aria-hidden />}
                {option.label}
                <span className="numbers">{formatCount(cards[option.value] ?? 0)}</span>
              </span>
            ),
          })}
          value={selected}
          onChange={(values) => change(choose(chosen, values))}
        />
      )}
    </ListFilter>
  )
}
