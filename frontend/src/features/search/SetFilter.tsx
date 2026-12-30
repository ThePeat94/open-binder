import { Select } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { setsQuery } from '../../api/cards.ts'
import { ownSetsQuery } from '../../api/entries.ts'
import { formatCount } from '../../format.ts'
import { findTerms, setTerms } from '../../shared/query.ts'
import classes from './FilterPanel.module.css'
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
  const { data: sets = [] } = useQuery(setsQuery)
  const own = ownSetsQuery({ collection: within?.collection, q: setTerms(query, 'set', []) })
  const { data: cards = {} } = useQuery({ ...own, enabled: !!within })
  const selected = findTerms(query, 'set')[0]?.value.toLowerCase() ?? null
  const offered = within ? sets.filter(({ code }) => cards[code] || code === selected) : sets
  return (
    <Select
      label={t.set}
      placeholder={t.allSets}
      searchable
      clearable
      {...(!within && { limit: SHOWN_AT_ONCE })}
      nothingFoundMessage={t.noSetFound}
      data={offered.map((set) => ({ value: set.code, label: `${set.name} (${set.code.toUpperCase()})` }))}
      {...(within && {
        maxDropdownHeight: 320,
        renderOption: ({ option }) => (
          <span className={classes.set}>
            {option.label}
            <span className="numbers">{formatCount(cards[option.value] ?? 0)}</span>
          </span>
        ),
      })}
      value={selected}
      onChange={(value) => onQueryChange(setTerms(query, 'set', value ? [{ operator: '=', value }] : []))}
    />
  )
}
