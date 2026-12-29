import { ActionIcon, Indicator, Select, TextInput, UnstyledButton } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconAdjustmentsHorizontal, IconSearch } from '@tabler/icons-react'
import { COLORS, FORMATS } from '../../../shared/api.ts'
import type { DeckSummary } from '../../../shared/decks.ts'
import { ManaSymbol } from '../../components/Mana.tsx'
import { type View, ViewToggle } from '../../components/ViewToggle.tsx'
import { COLOR_LABEL, FORMAT_LABEL } from '../../format.ts'
import { useIsWide } from '../../useIsWide.ts'
import classes from './DeckFilters.module.css'
import { DECK_SORTS, type DeckFilter, type DeckSort, labelsOf } from './findDecks.ts'
import { t } from './messages.ts'

type Props = {
  /** Before filtering. They decide which formats and labels there are to choose from. */
  decks: DeckSummary[]
  filter: DeckFilter
  onChange: (patch: Partial<DeckFilter>) => void
  sort: DeckSort
  onSort: (sort: DeckSort) => void
  view: View
  onView: (view: View) => void
}

/** On phones a button opens everything except for the search. */
export function DeckFilters({ decks, filter, onChange, sort, onSort, view, onView }: Props) {
  const isWide = useIsWide()
  const [isOpen, { toggle }] = useDisclosure(false)
  const formats = [
    ...FORMATS.filter((format) => decks.some((deck) => deck.format === format)).map((format) => ({
      value: format as string,
      label: FORMAT_LABEL[format],
    })),
    ...(decks.some(({ format }) => format === null) ? [{ value: 'none', label: t.noFormat }] : []),
  ]
  const labels = labelsOf(decks)
  const { q, format, colors, label } = filter
  const toggleColor = (letter: string) => {
    const others = colors.replace('c', '')
    if (letter === 'c') return onChange({ colors: colors === 'c' ? '' : 'c' })
    const isOn = others.includes(letter)
    onChange({
      colors: COLORS.map((color) => color.toLowerCase())
        .filter((color) => (color === letter ? !isOn : others.includes(color)))
        .join(''),
    })
  }

  return (
    <div className={classes.filters}>
      <TextInput
        className={classes.search}
        type="search"
        aria-label={t.searchDecks}
        placeholder={t.searchDecks}
        leftSection={<IconSearch size={16} />}
        value={q}
        onChange={(event) => onChange({ q: event.currentTarget.value })}
      />
      {!isWide && (
        <Indicator disabled={isOpen || !(format || colors || label)} size={9} offset={8}>
          <ActionIcon aria-label={t.filterAndSort} aria-expanded={isOpen} onClick={toggle}>
            <IconAdjustmentsHorizontal size={22} />
          </ActionIcon>
        </Indicator>
      )}
      <div className={classes.view}>
        <ViewToggle view={view} onChange={onView} labels={{ grid: t.showAsTiles, table: t.showAsList }} />
      </div>
      {(isWide || isOpen) && (
        <div className={classes.choices}>
          {(formats.length > 1 || format) && (
            <Select
              aria-label={t.format}
              placeholder={t.allFormats}
              clearable
              data={formats}
              value={format || null}
              onChange={(next) => onChange({ format: (next ?? '') as DeckFilter['format'] })}
            />
          )}
          {(labels.length > 0 || label) && (
            <Select
              aria-label={t.label}
              placeholder={t.allLabels}
              clearable
              searchable={labels.length > 8}
              data={labels}
              value={label || null}
              onChange={(next) => onChange({ label: next ?? '' })}
            />
          )}
          <Select
            className={classes.sort}
            aria-label={t.sortBy}
            allowDeselect={false}
            data={DECK_SORTS.map((value) => ({ value, label: t.sorts[value] }))}
            value={sort}
            onChange={(next) => next && onSort(next)}
          />
          {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would need a legend that repeats the label */}
          <div className={classes.mana} role="group" aria-label={t.colors}>
            {[...COLORS, 'C' as const].map((symbol) => (
              <UnstyledButton
                key={symbol}
                className={classes.pip}
                aria-label={symbol === 'C' ? t.colorless : COLOR_LABEL[symbol]}
                aria-pressed={colors.includes(symbol.toLowerCase())}
                onClick={() => toggleColor(symbol.toLowerCase())}
              >
                <ManaSymbol symbol={symbol} />
              </UnstyledButton>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
