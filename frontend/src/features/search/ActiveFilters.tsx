import { UnstyledButton } from '@mantine/core'
import { IconX } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { setsQuery } from '../../api/cards.ts'
import { ManaSymbol } from '../../components/Mana.tsx'
import { removeTerms } from '../../shared/query.ts'
import classes from './ActiveFilters.module.css'
import { describeFilter, nameOf } from './describeFilter.ts'
import { clearFilters, listFilters } from './filters.ts'
import { t } from './messages.ts'

type Props = {
  query: string
  onQueryChange: (query: string) => void
  /** Only for the search over all cards. */
  prints?: boolean
  onPrintsChange?: (prints: boolean) => void
}

/** Shows above the results what narrows them down. A click takes one filter away. */
export function ActiveFilters({ query, onQueryChange, prints = false, onPrintsChange }: Props) {
  const { data: sets } = useQuery(setsQuery)
  const filters = listFilters(query)
  if (!filters.length && !prints) return null
  const clear = () => {
    onQueryChange(clearFilters(query))
    if (prints) onPrintsChange?.(false)
  }
  return (
    <ul className={classes.filters} aria-label={t.activeFilters}>
      {filters.map((term) => {
        const label = describeFilter(term, sets)
        return (
          <Filter key={term.start} name={nameOf(label)} onRemove={() => onQueryChange(removeTerms(query, [term]))}>
            <span className={classes.text}>{label.text}</span>
            {label.mana.map((symbol) => (
              <ManaSymbol key={symbol} symbol={symbol} />
            ))}
          </Filter>
        )
      })}
      {prints && (
        <Filter name={t.everyPrinting} onRemove={() => onPrintsChange?.(false)}>
          <span className={classes.text}>{t.everyPrinting}</span>
        </Filter>
      )}
      <li>
        <UnstyledButton className={classes.clear} onClick={clear}>
          {t.clearFilters}
        </UnstyledButton>
      </li>
    </ul>
  )
}

type FilterProps = { name: string; onRemove: () => void; children: ReactNode }

const Filter = ({ name, onRemove, children }: FilterProps) => (
  <li>
    <UnstyledButton className={classes.filter} aria-label={t.removeFilter(name)} onClick={onRemove}>
      {children}
      <IconX className={classes.remove} size={15} aria-hidden />
    </UnstyledButton>
  </li>
)
