import { MultiSelect, Select, type SelectProps } from '@mantine/core'
import { IconCheck } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { collectionsQuery } from '../../api/collections.ts'
import { CollectionMark } from '../../components/CollectionMark.tsx'
import { collectionName } from '../../format.ts'
import { isSameName } from '../../isSameName.ts'
import { UNSORTED } from '../../shared/collections.ts'
import classes from './CollectionFilter.module.css'
import { type Choice, listTerms, writeList } from './filters.ts'
import { ListFilter } from './ListFilter.tsx'
import { t } from './messages.ts'

type Props = { query: string; onQueryChange: (query: string) => void }

export function CollectionFilter({ query, onQueryChange }: Props) {
  const id = useId()
  const { data: collections = [] } = useQuery(collectionsQuery)
  const names = collections.map(collectionName)
  const chosen = listTerms(query, 'collection').map(
    ({ operator, value }): Choice => ({ operator, value: names.find((name) => isSameName(name, value)) ?? value }),
  )
  const selected = chosen.map(({ value }) => value)
  const colorOf = (name: string) => collections.find((collection) => collectionName(collection) === name)?.color
  const mark = (name: string) => <CollectionMark color={colorOf(name) ?? 'gray'} />
  /** The unsorted cards have a name in every language, so an exact comparison would not find them. */
  const isUnsorted = (name: string) => name === collectionName({ id: UNSORTED, name })
  const choose = (values: string[]) =>
    values.map(
      (value): Choice =>
        chosen.find((choice) => choice.value === value) ?? { operator: isUnsorted(value) ? ':' : '=', value },
    )
  const field = {
    id,
    'aria-label': t.collection,
    data: [...new Set([...names, ...selected])],
    renderOption: ({ option, checked }) => (
      <span className={classes.collection}>
        {checked && <IconCheck size={16} aria-hidden />}
        {mark(option.value)}
        {option.label}
      </span>
    ),
  } satisfies SelectProps
  return (
    <ListFilter
      kind="collection"
      label={t.collection}
      fieldId={id}
      query={query}
      onQueryChange={onQueryChange}
      value={chosen}
      write={(query, chosen, isWithout) => writeList(query, 'collection', chosen, isWithout)}
    >
      {(change, isWithout) =>
        isWithout || selected.length > 1 ? (
          <MultiSelect
            {...field}
            placeholder={selected.length ? undefined : t.choose}
            value={selected}
            onChange={(values) => change(choose(values))}
          />
        ) : (
          <Select
            {...field}
            clearable
            placeholder={t.allCollections}
            leftSection={selected[0] && mark(selected[0])}
            value={selected[0] ?? null}
            onChange={(value) => change(choose(value ? [value] : []))}
          />
        )
      }
    </ListFilter>
  )
}
