import { Input, Switch } from '@mantine/core'
import { type ReactNode, useState } from 'react'
import { type ListKind, listTerms } from './filters.ts'
import classes from './ListFilter.module.css'
import { t } from './messages.ts'

type Props<T> = {
  kind: ListKind
  label: string
  /** Of the only field that belongs to the label. */
  fieldId?: string
  query: string
  onQueryChange: (query: string) => void
  value: T
  write: (query: string, value: T, isWithout: boolean) => string
  children: (change: (value: T) => void, isWithout: boolean) => ReactNode
}

/** A filter that shows only cards with the chosen values, or only cards without them. */
export function ListFilter<T>({ kind, label, fieldId, query, onQueryChange, value, write, children }: Props<T>) {
  /** Only counts while nothing is chosen, because then the search text cannot say it. */
  const [isNextWithout, setNextWithout] = useState(false)
  const isWithout = listTerms(query, kind)[0]?.negated ?? isNextWithout

  const change = (next: T, without = isWithout) => {
    const nextQuery = write(query, next, without)
    setNextWithout(without && !listTerms(nextQuery, kind).length)
    if (nextQuery !== query) onQueryChange(nextQuery)
  }

  return (
    <Input.Wrapper role="group" aria-label={label} data-without={isWithout || undefined}>
      <div className={classes.heading}>
        <Input.Label labelElement={fieldId ? 'label' : 'div'} htmlFor={fieldId}>
          {label}
        </Input.Label>
        <Switch
          size="xs"
          labelPosition="left"
          classNames={{ root: classes.exclude, body: classes.body, label: classes.label }}
          label={t.exclude}
          aria-label={t.excludeFrom(label)}
          checked={isWithout}
          onChange={(event) => change(value, event.currentTarget.checked)}
        />
      </div>
      {children((next) => change(next), isWithout)}
    </Input.Wrapper>
  )
}
