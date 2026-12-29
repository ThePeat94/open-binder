import {
  Button,
  Checkbox,
  Input,
  MultiSelect,
  RangeSlider,
  SegmentedControl,
  Select,
  Stack,
  TagsInput,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core'
import { useDebouncedCallback } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { setsQuery } from '../../api/cards.ts'
import { collectionsQuery } from '../../api/collections.ts'
import { tagsQuery } from '../../api/tags.ts'
import { CollectionMark } from '../../components/CollectionMark.tsx'
import { ManaSymbol } from '../../components/Mana.tsx'
import { CARD_TYPE_LABEL, COLOR_LABEL, collectionName, FORMAT_LABEL, MANA_LABEL, RARITY_LABEL } from '../../format.ts'
import { COLORS, FORMATS, type Rarity } from '../../shared/api.ts'
import { UNSORTED } from '../../shared/collections.ts'
import { findTerms, setTerms } from '../../shared/query.ts'
import classes from './FilterPanel.module.css'
import { FilterToggles } from './FilterToggles.tsx'
import {
  type ColorMode,
  listFilters,
  MAIN_TYPES,
  MV_MAX,
  type Ownership,
  readColors,
  readFormat,
  readManaValue,
  readOwnership,
  readRarities,
  readTypes,
  removeTerms,
  writeColors,
  writeManaValue,
  writeOwnership,
  writeRarities,
  writeTypes,
} from './filters.ts'
import { t } from './messages.ts'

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

      <ColorFilters query={query} onQueryChange={onQueryChange} />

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

      <ManaValue value={readManaValue(query)} onChange={(range) => onQueryChange(writeManaValue(query, range))} />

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

      <RulesText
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

type FilterProps = Pick<Props, 'query' | 'onQueryChange'>

function ColorFilters({ query, onQueryChange }: FilterProps) {
  const color = readColors(query)
  const isActive = color.colors.length > 0 || color.colorless
  return (
    <Input.Wrapper role="group" aria-label={t.color} label={t.color} labelElement="div">
      <div className={classes.mana}>
        {COLORS.map((letter) => {
          const active = color.colors.includes(letter)
          return (
            <UnstyledButton
              key={letter}
              className={classes.pip}
              aria-pressed={active}
              aria-label={COLOR_LABEL[letter]}
              onClick={() => {
                const colors = active ? color.colors.filter((other) => other !== letter) : [...color.colors, letter]
                const sorted = COLORS.filter((other) => colors.includes(other))
                onQueryChange(writeColors(query, { ...color, colors: sorted, colorless: false }))
              }}
            >
              <ManaSymbol symbol={letter} />
            </UnstyledButton>
          )
        })}
        <UnstyledButton
          className={classes.pip}
          aria-pressed={color.colorless}
          aria-label={MANA_LABEL.C}
          onClick={() => onQueryChange(writeColors(query, { ...color, colors: [], colorless: !color.colorless }))}
        >
          <ManaSymbol symbol="C" />
        </UnstyledButton>
      </div>
      {isActive && (
        <SegmentedControl
          fullWidth
          size="xs"
          mt="sm"
          aria-label={t.colorMatch}
          value={color.mode}
          onChange={(mode) => onQueryChange(writeColors(query, { ...color, mode: mode as ColorMode }))}
          data={[
            { value: 'includes', label: t.includes },
            { value: 'exactly', label: t.exactly },
            { value: 'commander', label: t.commander },
          ]}
        />
      )}
    </Input.Wrapper>
  )
}

function CollectionFilter({ query, onQueryChange }: FilterProps) {
  const { data: collections = [] } = useQuery(collectionsQuery)
  const typed = findTerms(query, 'collection')[0]?.value
  const names = collections.map(collectionName)
  const selected = names.find((name) => name.toLowerCase() === typed?.toLowerCase()) ?? typed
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

function RulesText({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  const lastSent = useRef(value)
  useEffect(() => {
    if (value === lastSent.current) return
    lastSent.current = value
    setDraft(value)
  }, [value])
  const send = useDebouncedCallback((next: string) => {
    lastSent.current = next
    onChange(next)
  }, 300)

  return (
    <TextInput
      label={t.rulesText}
      placeholder={t.rulesTextExample}
      value={draft}
      onChange={(event) => {
        const next = event.currentTarget.value.replaceAll('"', '')
        setDraft(next)
        send(next.trim())
      }}
    />
  )
}

function ManaValue({ value, onChange }: { value: [number, number]; onChange: (value: [number, number]) => void }) {
  const [dragged, setDragged] = useState<[number, number] | null>(null)
  const [min, max] = dragged ?? value
  const label = (mark: number) => (mark === MV_MAX ? `${MV_MAX}+` : String(mark))

  return (
    <Input.Wrapper role="group" aria-label={t.manaValue} label={t.manaValue} labelElement="div">
      <RangeSlider
        className={classes.slider}
        min={0}
        max={MV_MAX}
        minRange={0}
        label={label}
        thumbFromLabel={t.minManaValue}
        thumbToLabel={t.maxManaValue}
        marks={[0, 2, 4, 6, 8, MV_MAX].map((mark) => ({ value: mark, label: label(mark) }))}
        value={[min, max]}
        onChange={setDragged}
        onChangeEnd={(range) => {
          setDragged(null)
          onChange(range)
        }}
      />
    </Input.Wrapper>
  )
}
