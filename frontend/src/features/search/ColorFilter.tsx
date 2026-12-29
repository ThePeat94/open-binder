import { Input, SegmentedControl, UnstyledButton } from '@mantine/core'
import { ManaSymbol } from '../../components/Mana.tsx'
import { COLOR_LABEL, MANA_LABEL } from '../../format.ts'
import { COLORS } from '../../shared/api.ts'
import classes from './ColorFilter.module.css'
import { type ColorMode, readColors, writeColors } from './filters.ts'
import { t } from './messages.ts'

type Props = { query: string; onQueryChange: (query: string) => void }

export function ColorFilter({ query, onQueryChange }: Props) {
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
