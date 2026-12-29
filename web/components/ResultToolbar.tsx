import { ActionIcon, Select, Text } from '@mantine/core'
import { IconSortAscending, IconSortDescending } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { t } from './messages.ts'
import classes from './ResultToolbar.module.css'

type Props<S extends string> = {
  summary: ReactNode
  sort: S
  desc: boolean
  options: { value: S; label: string; descFirst?: boolean }[]
  onSort: (sort: S, desc: boolean) => void
  /** Stands between the summary and the order. */
  children?: ReactNode
}

export function ResultToolbar<S extends string>({ summary, sort, desc, options, onSort, children }: Props<S>) {
  const Icon = desc ? IconSortDescending : IconSortAscending
  return (
    <div className={classes.toolbar}>
      <Text aria-live="polite">{summary}</Text>
      {children && <div className={classes.extra}>{children}</div>}
      <div className={classes.sort}>
        <Select
          aria-label={t.sortBy}
          size="xs"
          w={{ base: 140, sm: 170 }}
          allowDeselect={false}
          data={options.map(({ value, label }) => ({ value: value as string, label }))}
          value={sort as string}
          onChange={(value) => {
            const option = options.find((candidate) => candidate.value === value)
            if (option) onSort(option.value, option.descFirst ?? false)
          }}
        />
        <ActionIcon aria-label={desc ? t.sortAscending : t.sortDescending} onClick={() => onSort(sort, !desc)}>
          <Icon size={20} />
        </ActionIcon>
      </div>
    </div>
  )
}
