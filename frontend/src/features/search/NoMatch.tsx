import { Button, Stack, Text } from '@mantine/core'
import { setTerms } from '../../shared/query.ts'
import { clearFilters, listFilters } from './filters.ts'
import { t } from './messages.ts'

type Props = { query: string; onQueryChange: (query: string) => void }

/** Says what to try next when a search finds nothing. */
export function NoMatch({ query, onQueryChange }: Props) {
  const filters = listFilters(query)
  return (
    <Stack align="start" gap="sm">
      <Text>{filters.length ? t.noMatch : t.noName}</Text>
      {filters.length ? (
        <Button variant="default" onClick={() => onQueryChange(clearFilters(query))}>
          {t.clearFilters}
        </Button>
      ) : (
        <Button variant="default" onClick={() => onQueryChange(setTerms(query, 'include', [{ value: 'extras' }]))}>
          {t.withExtras}
        </Button>
      )}
    </Stack>
  )
}
