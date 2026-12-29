import { Button, Checkbox, MultiSelect, SegmentedControl, Select, Stack, TagsInput, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { setsQuery } from '../../api/cards.ts'
import { tagsQuery } from '../../api/tags.ts'
import { CARD_TYPE_LABEL, FORMAT_LABEL, RARITY_LABEL } from '../../format.ts'
import { FORMATS, type Rarity } from '../../shared/api.ts'
import { findTerms, setTerms } from '../../shared/query.ts'
import { CollectionFilter } from './CollectionFilter.tsx'
import { ColorFilter } from './ColorFilter.tsx'
import classes from './FilterPanel.module.css'
import { FilterToggles } from './FilterToggles.tsx'
import {
  listFilters,
  MAIN_TYPES,
  type Ownership,
  readFormat,
  readManaValue,
  readOwnership,
  readRarities,
  readTypes,
  removeTerms,
  writeManaValue,
  writeOwnership,
  writeRarities,
  writeTypes,
} from './filters.ts'
import { ManaValueFilter } from './ManaValueFilter.tsx'
import { t } from './messages.ts'
import { RulesTextFilter } from './RulesTextFilter.tsx'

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
  /** On the page of a collection there is no question about owning the cards or where they are. */
  isInCollection?: boolean
  /** Only for the search over all cards. */
  prints?: boolean
  onPrintsChange?: (prints: boolean) => void
}

export function FilterPanel({ query, onQueryChange, isInCollection, prints = false, onPrintsChange }: Props) {
  const { data: sets = [] } = useQuery(setsQuery)
  const { data: tags = [] } = useQuery(tagsQuery)
  const selectedTags = findTerms(query, 'tag').map((term) => term.value)
  const types = readTypes(query)
  const filters = listFilters(query)

  return (
    <Stack gap={18}>
      <div className={classes.heading}>
        <Title order={2} size="h4">
          {t.filters}
        </Title>
        {(filters.length > 0 || prints) && (
          <Button
            variant="subtle"
            size="compact-md"
            onClick={() => {
              onQueryChange(removeTerms(query, filters))
              if (prints) onPrintsChange?.(false)
            }}
          >
            {t.clearFilters}
          </Button>
        )}
      </div>

      {!isInCollection && (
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

      <div>
        <FilterToggles
          label={t.type}
          options={TYPE_OPTIONS}
          value={types.main}
          onChange={(main) => onQueryChange(writeTypes(query, { ...types, main }))}
        />
        <TagsInput
          mt="sm"
          aria-label={t.subtype}
          placeholder={types.more.length ? undefined : t.subtypeExample}
          data={SUBTYPES}
          value={types.more}
          onChange={(more) => onQueryChange(writeTypes(query, { ...types, more }))}
        />
      </div>

      <ManaValueFilter value={readManaValue(query)} onChange={(range) => onQueryChange(writeManaValue(query, range))} />

      <FilterToggles
        label={t.rarity}
        options={RARITY_OPTIONS}
        value={readRarities(query)}
        onChange={(rarities) => onQueryChange(writeRarities(query, rarities))}
      />

      <Select
        label={t.set}
        placeholder={t.allSets}
        searchable
        clearable
        limit={60}
        nothingFoundMessage={t.noSetFound}
        data={sets.map((set) => ({ value: set.code, label: `${set.name} (${set.code.toUpperCase()})` }))}
        value={findTerms(query, 'set')[0]?.value.toLowerCase() ?? null}
        onChange={(value) => onQueryChange(setTerms(query, 'set', value ? [{ operator: '=', value }] : []))}
      />

      {!isInCollection && <CollectionFilter query={query} onQueryChange={onQueryChange} />}

      {(tags.length > 0 || selectedTags.length > 0) && (
        <MultiSelect
          label={t.tags}
          placeholder={selectedTags.length ? undefined : t.allTags}
          searchable
          clearable
          data={[...new Set([...tags.map((tag) => tag.name), ...selectedTags])]}
          value={selectedTags}
          onChange={(values) =>
            onQueryChange(
              setTerms(
                query,
                'tag',
                values.map((value) => ({ value })),
              ),
            )
          }
        />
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
