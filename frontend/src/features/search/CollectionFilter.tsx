import { Select } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { collectionsQuery } from '../../api/collections.ts'
import { CollectionMark } from '../../components/CollectionMark.tsx'
import { collectionName } from '../../format.ts'
import { isSameName } from '../../isSameName.ts'
import { UNSORTED } from '../../shared/collections.ts'
import { findTerms, setTerms } from '../../shared/query.ts'
import classes from './CollectionFilter.module.css'
import { t } from './messages.ts'

type Props = { query: string; onQueryChange: (query: string) => void }

export function CollectionFilter({ query, onQueryChange }: Props) {
  const { data: collections = [] } = useQuery(collectionsQuery)
  const typed = findTerms(query, 'collection')[0]?.value
  const names = collections.map(collectionName)
  const selected = typed && (names.find((name) => isSameName(name, typed)) ?? typed)
  const colorOf = (name: string) => collections.find((collection) => collectionName(collection) === name)?.color
  const mark = (name: string) => <CollectionMark color={colorOf(name) ?? 'gray'} />
  /** The unsorted cards have a name in every language, so an exact comparison would not find them. */
  const isUnsorted = (name: string) => name === collectionName({ id: UNSORTED, name })
  return (
    <Select
      label={t.collection}
      placeholder={t.allCollections}
      clearable
      data={[...new Set([...names, ...(selected ? [selected] : [])])]}
      leftSection={selected && mark(selected)}
      renderOption={({ option }) => (
        <span className={classes.collection}>
          {mark(option.value)}
          {option.label}
        </span>
      )}
      value={selected ?? null}
      onChange={(name) =>
        onQueryChange(
          setTerms(query, 'collection', name ? [{ operator: isUnsorted(name) ? ':' : '=', value: name }] : []),
        )
      }
    />
  )
}
