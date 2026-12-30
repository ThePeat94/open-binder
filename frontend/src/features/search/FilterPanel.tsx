import { Button, Checkbox, MultiSelect, SegmentedControl, Select, Stack, TagsInput, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { tagsQuery } from '../../api/tags.ts'
import { CARD_TYPE_LABEL, FORMAT_LABEL, RARITY_LABEL } from '../../format.ts'
import { FORMATS, type Rarity } from '../../shared/api.ts'
import { findTerms, setTerms } from '../../shared/query.ts'
import { CollectionFilter } from './CollectionFilter.tsx'
import { ColorFilter } from './ColorFilter.tsx'
import classes from './FilterPanel.module.css'
import { FilterToggles } from './FilterToggles.tsx'
import {
  clearFilters,
  listFilters,
  listTerms,
  MAIN_TYPES,
  type Ownership,
  readFormat,
  readManaValue,
  readOwnership,
  readRarities,
  readTypes,
  writeList,
  writeManaValue,
  writeOwnership,
  writeRarities,
  writeTypes,
} from './filters.ts'
import { ListFilter } from './ListFilter.tsx'
import { ManaValueFilter } from './ManaValueFilter.tsx'
import { t } from './messages.ts'
import { RulesTextFilter } from './RulesTextFilter.tsx'
import { SetFilter } from './SetFilter.tsx'

const SUBTYPES = [
  'Legendary',
  'Basic',
  'Aura',
  'Equipment',
  'Vehicle',
  'Angel',
  'Dragon',
  'Elf',
  'Goblin',
  'Human',
  'Merfolk',
  'Vampire',
  'Wizard',
  'Zombie',
]
const MAIN_RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'mythic']

const TYPE_OPTIONS = MAIN_TYPES.map((type) => ({
  value: type,
  label: CARD_TYPE_LABEL[type],
  icon: <i className={`ms ms-${type}`} />,
}))
const RARITY_OPTIONS = MAIN_RARITIES.map((rarity) => ({
  value: rarity,
  label: RARITY_LABEL[rarity],
  icon: <span className={classes.gem} />,
  color: `var(--rarity-${rarity})`,
}))

type Props = {
  query: string
  onQueryChange: (query: string) => void
  /** On the page of a collection, or of all cards that the user has, nobody asks who has them or where they are. */
  within?: { collection: number | undefined }
  /** Only for the search over all cards. */
  prints?: boolean
  onPrintsChange?: (prints: boolean) => void
}

export function FilterPanel({ query, onQueryChange, within, prints = false, onPrintsChange }: Props) {
  const { data: tags = [] } = useQuery(tagsQuery)
  const selectedTags = listTerms(query, 'tag').map((term) => term.value)
  const tagsId = useId()
  const types = readTypes(query)
  const list = { query, onQueryChange }
  // A new key also turns "Exclude" off where nothing is chosen yet.
  const [clears, setClears] = useState(0)

  return (
    <Stack key={clears} gap={18}>
      <div className={classes.heading}>
        <Title order={2} size="h4">
          {t.filters}
        </Title>
        {(listFilters(query).length > 0 || prints) && (
          <Button
            variant="subtle"
            size="compact-md"
            onClick={() => {
              setClears(clears + 1)
              onQueryChange(clearFilters(query))
              if (prints) onPrintsChange?.(false)
            }}
          >
            {t.clearFilters}
          </Button>
        )}
      </div>

      {!within && (
        <SegmentedControl
          fullWidth
          aria-label={t.ownership}
          value={readOwnership(query)}
          onChange={(value) => onQueryChange(writeOwnership(query, value as Ownership))}
          data={[
            { value: 'all', label: t.all },
            { value: 'owned', label: t.owned },
            { value: 'missing', label: t.missing },
          ]}
        />
      )}

      <ColorFilter query={query} onQueryChange={onQueryChange} />

      <ListFilter kind="type" label={t.type} {...list} value={types} write={writeTypes}>
        {(change) => (
          <>
            <FilterToggles options={TYPE_OPTIONS} value={types.main} onChange={(main) => change({ ...types, main })} />
            <TagsInput
              mt="sm"
              aria-label={t.subtype}
              placeholder={types.more.length ? undefined : t.subtypeExample}
              data={SUBTYPES}
              value={types.more}
              onChange={(more) => change({ ...types, more })}
            />
          </>
        )}
      </ListFilter>

      <ManaValueFilter value={readManaValue(query)} onChange={(range) => onQueryChange(writeManaValue(query, range))} />

      <ListFilter kind="rarity" label={t.rarity} {...list} value={readRarities(query)} write={writeRarities}>
        {(change) => <FilterToggles options={RARITY_OPTIONS} value={readRarities(query)} onChange={change} />}
      </ListFilter>

      <SetFilter query={query} onQueryChange={onQueryChange} within={within} />

      {!within && <CollectionFilter query={query} onQueryChange={onQueryChange} />}

      {(tags.length > 0 || selectedTags.length > 0) && (
        <ListFilter
          kind="tag"
          label={t.tags}
          fieldId={tagsId}
          {...list}
          value={selectedTags}
          write={(query, values, isWithout) =>
            writeList(
              query,
              'tag',
              values.map((value) => ({ value })),
              isWithout,
            )
          }
        >
          {(change, isWithout) => (
            <MultiSelect
              id={tagsId}
              aria-label={t.tags}
              placeholder={selectedTags.length ? undefined : isWithout ? t.choose : t.allTags}
              searchable
              clearable
              data={[...new Set([...tags.map((tag) => tag.name), ...selectedTags])]}
              value={selectedTags}
              onChange={change}
            />
          )}
        </ListFilter>
      )}

      <Select
        label={t.legalIn}
        placeholder={t.allFormats}
        clearable
        data={FORMATS.map((format) => ({ value: format, label: FORMAT_LABEL[format] }))}
        value={readFormat(query)}
        onChange={(value) => onQueryChange(setTerms(query, 'format', value ? [{ value }] : []))}
      />

      <RulesTextFilter
        value={findTerms(query, 'text')[0]?.value ?? ''}
        onChange={(value) => onQueryChange(setTerms(query, 'text', value ? [{ value }] : []))}
      />

      {onPrintsChange && (
        <Stack gap="sm">
          <Checkbox
            label={t.everyPrinting}
            checked={prints}
            onChange={(event) => onPrintsChange(event.currentTarget.checked)}
          />
          <Checkbox
            label={t.extras}
            checked={findTerms(query, 'include').length > 0}
            onChange={(event) =>
              onQueryChange(setTerms(query, 'include', event.currentTarget.checked ? [{ value: 'extras' }] : []))
            }
          />
        </Stack>
      )}
    </Stack>
  )
}
