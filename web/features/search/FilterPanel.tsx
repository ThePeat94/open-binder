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
  UnstyledButton,
} from '@mantine/core'
import { useDebouncedCallback } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { COLORS, FORMATS, type Rarity } from '../../../shared/api.ts'
import { findTerms, setTerms } from '../../../shared/query.ts'
import { setsQuery, tagsQuery } from '../../api/queries.ts'
import { ManaSymbol } from '../../components/Mana.tsx'
import { COLOR_LABEL, FORMAT_LABEL, RARITY_LABEL } from '../../format.ts'
import classes from './FilterPanel.module.css'
import {
  type ColorMode,
  MV_MAX,
  type Ownership,
  readColors,
  readFormat,
  readManaValue,
  readOwnership,
  readRarities,
  writeColors,
  writeManaValue,
  writeOwnership,
  writeRarities,
} from './filters.ts'
import { t } from './messages.ts'

const CARD_TYPES = [
  'Creature',
  'Instant',
  'Sorcery',
  'Artifact',
  'Enchantment',
  'Planeswalker',
  'Land',
  'Battle',
  'Legendary',
]
const MAIN_RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'mythic']

type Props = {
  query: string
  onQueryChange: (query: string) => void
  /** Only for the search over all cards, not inside a collection. */
  prints?: boolean
  onPrintsChange?: (prints: boolean) => void
}

export function FilterPanel({ query, onQueryChange, prints = false, onPrintsChange }: Props) {
  const sets = useQuery(setsQuery)
  const tags = useQuery(tagsQuery).data ?? []
  const selectedTags = findTerms(query, 'tag').map((term) => term.value)
  const color = readColors(query)
  const rarities = readRarities(query)

  return (
    <Stack gap="md">
      {onPrintsChange && (
        <SegmentedControl
          fullWidth
          aria-label={t.collection}
          value={readOwnership(query)}
          onChange={(value) => onQueryChange(writeOwnership(query, value as Ownership))}
          data={[
            { value: 'all', label: t.all },
            { value: 'owned', label: t.owned },
            { value: 'missing', label: t.missing },
          ]}
        />
      )}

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
            aria-label={t.colorless}
            onClick={() => onQueryChange(writeColors(query, { ...color, colors: [], colorless: !color.colorless }))}
          >
            <ManaSymbol symbol="C" />
          </UnstyledButton>
        </div>
        <SegmentedControl
          fullWidth
          size="xs"
          mt="sm"
          aria-label={t.colorMatch}
          disabled={!color.colors.length && !color.colorless}
          value={color.mode}
          onChange={(mode) => onQueryChange(writeColors(query, { ...color, mode: mode as ColorMode }))}
          data={[
            { value: 'includes', label: t.includes },
            { value: 'exactly', label: t.exactly },
            { value: 'commander', label: t.commander },
          ]}
        />
      </Input.Wrapper>

      <TagsInput
        label={t.type}
        placeholder={t.typeExample}
        data={CARD_TYPES}
        value={findTerms(query, 'type').map((term) => term.value)}
        onChange={(types) =>
          onQueryChange(
            setTerms(
              query,
              'type',
              types.map((value) => ({ value })),
            ),
          )
        }
      />

      <RulesText
        value={findTerms(query, 'text')[0]?.value ?? ''}
        onChange={(value) => onQueryChange(setTerms(query, 'text', value ? [{ value }] : []))}
      />

      <ManaValue value={readManaValue(query)} onChange={(range) => onQueryChange(writeManaValue(query, range))} />

      <Input.Wrapper role="group" aria-label={t.rarity} label={t.rarity} labelElement="div">
        <div className={classes.rarities}>
          {MAIN_RARITIES.map((rarity) => {
            const active = rarities.includes(rarity)
            return (
              <UnstyledButton
                key={rarity}
                className={classes.rarity}
                style={{ '--rarity': `var(--rarity-${rarity})` }}
                aria-pressed={active}
                onClick={() =>
                  onQueryChange(
                    writeRarities(query, active ? rarities.filter((other) => other !== rarity) : [...rarities, rarity]),
                  )
                }
              >
                {RARITY_LABEL[rarity]}
              </UnstyledButton>
            )
          })}
        </div>
      </Input.Wrapper>

      <Select
        label={t.set}
        placeholder={t.allSets}
        searchable
        clearable
        limit={60}
        nothingFoundMessage={t.noSetFound}
        data={(sets.data ?? []).map((set) => ({ value: set.code, label: `${set.name} (${set.code.toUpperCase()})` }))}
        value={findTerms(query, 'set')[0]?.value.toLowerCase() ?? null}
        onChange={(value) => onQueryChange(setTerms(query, 'set', value ? [{ operator: '=', value }] : []))}
      />

      <Select
        label={t.legalIn}
        placeholder={t.allFormats}
        clearable
        data={FORMATS.map((format) => ({ value: format, label: FORMAT_LABEL[format] }))}
        value={readFormat(query)}
        onChange={(value) => onQueryChange(setTerms(query, 'format', value ? [{ value }] : []))}
      />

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

      {onPrintsChange && (
        <Stack gap="xs">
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

      <Button variant="default" disabled={!query && !prints} onClick={() => onQueryChange('')}>
        {t.resetFilters}
      </Button>
    </Stack>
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
