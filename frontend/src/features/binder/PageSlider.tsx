import { ActionIcon, Slider } from '@mantine/core'
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { useState } from 'react'
import { t } from './messages.ts'
import classes from './PageSlider.module.css'

type Props = {
  turns: number
  lastTurn: number
  describe: (turns: number) => string
  onChange: (turns: number) => void
  previous: (() => void) | undefined
  next: (() => void) | undefined
}

export function PageSlider({ turns, lastTurn, describe, onChange, previous, next }: Props) {
  /** While the user moves the slider, the binder still shows the page from before. */
  const [wanted, setWanted] = useState<number | null>(null)
  const value = wanted ?? turns
  return (
    <div className={classes.bar}>
      <ActionIcon size="xl" aria-label={t.previous} disabled={!previous} onClick={previous}>
        <IconChevronLeft size={26} />
      </ActionIcon>
      <div className={classes.place}>
        <output className="numbers">{describe(value)}</output>
        {lastTurn > 0 && (
          <Slider
            size="sm"
            label={null}
            thumbLabel={t.chooseTurn}
            max={lastTurn}
            value={value}
            onChange={setWanted}
            onChangeEnd={(chosen) => {
              setWanted(null)
              onChange(chosen)
            }}
          />
        )}
      </div>
      <ActionIcon size="xl" aria-label={t.next} disabled={!next} onClick={next}>
        <IconChevronRight size={26} />
      </ActionIcon>
    </div>
  )
}
