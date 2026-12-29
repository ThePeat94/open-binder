import { Select, SimpleGrid } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { collectionsQuery } from '../../api/collections.ts'
import { CONDITION_LABEL, collectionName, FINISH_LABEL, LANGUAGE_LABEL } from '../../format.ts'
import { CONDITIONS, type Condition, type Finish, LANGUAGES, type Language } from '../../shared/collections.ts'
import { t } from './messages.ts'
import type { AddDefaults } from './useAddDefaults.ts'

type Props = { values: AddDefaults; finishes: Finish[]; onChange: (patch: Partial<AddDefaults>) => void }

const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((value) => ({ value, label: labels[value] }))

/** Without a collection in the values there is no field for it, and none for the finish without a choice. */
export function EntryFields({ values, finishes, onChange }: Props) {
  const collections = useQuery(collectionsQuery).data ?? []
  const shared = { size: 'xs', allowDeselect: false, comboboxProps: { withinPortal: false } } as const
  return (
    <SimpleGrid cols={2} spacing="xs">
      {values.collectionId !== undefined && collections.length > 1 && (
        <Select
          {...shared}
          style={{ gridColumn: '1 / -1' }}
          label={t.collection}
          data={collections.map((collection) => ({ value: String(collection.id), label: collectionName(collection) }))}
          value={String(values.collectionId)}
          onChange={(value) => value && onChange({ collectionId: Number(value) })}
        />
      )}
      {finishes.length > 0 && (
        <Select
          {...shared}
          label={t.finish}
          data={options(finishes, FINISH_LABEL)}
          value={values.finish}
          onChange={(value) => value && onChange({ finish: value as Finish })}
        />
      )}
      <Select
        {...shared}
        style={{ gridColumn: finishes.length > 0 ? undefined : '1 / -1' }}
        label={t.language}
        data={options(LANGUAGES, LANGUAGE_LABEL)}
        value={values.language}
        onChange={(value) => value && onChange({ language: value as Language })}
      />
      <Select
        {...shared}
        style={{ gridColumn: '1 / -1' }}
        label={t.condition}
        data={options(CONDITIONS, CONDITION_LABEL)}
        value={values.condition}
        onChange={(value) => value && onChange({ condition: value as Condition })}
      />
    </SimpleGrid>
  )
}
