import { Input, RangeSlider } from '@mantine/core'
import { useState } from 'react'
import { MV_MAX } from './filters.ts'
import classes from './ManaValueFilter.module.css'
import { t } from './messages.ts'

type Props = { value: [number, number]; onChange: (value: [number, number]) => void }

export function ManaValueFilter({ value, onChange }: Props) {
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
