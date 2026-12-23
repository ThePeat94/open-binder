import { ActionIcon, Group, Select, Text } from '@mantine/core'
import { IconSortAscending, IconSortDescending } from '@tabler/icons-react'
import type { ReactNode } from 'react'

type Props<S extends string> = {
  summary: ReactNode
  sort: S
  desc: boolean
  options: { value: S; label: string; descFirst?: boolean }[]
  onSort: (sort: S, desc: boolean) => void
}

export function ResultToolbar<S extends string>({ summary, sort, desc, options, onSort }: Props<S>) {
  const Icon = desc ? IconSortDescending : IconSortAscending
  return (
    <Group justify="space-between" mb="md" wrap="nowrap">
      <Text aria-live="polite">{summary}</Text>
      <Group gap={4} wrap="nowrap">
        <Select
          aria-label="Sortieren nach"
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
        <ActionIcon
          aria-label={desc ? 'Aufsteigend sortieren' : 'Absteigend sortieren'}
          onClick={() => onSort(sort, !desc)}
        >
          <Icon size={20} />
        </ActionIcon>
      </Group>
    </Group>
  )
}
