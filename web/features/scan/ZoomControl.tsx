import { UnstyledButton } from '@mantine/core'
import { IconMinus, IconPlus } from '@tabler/icons-react'
import classes from './ZoomControl.module.css'
import { largerZoom, smallerZoom, type Zoom } from './zoom.ts'

const format = (zoom: number) => `${zoom.toLocaleString('de-DE', { maximumFractionDigits: 2 })}×`

export function ZoomControl({ zoom: { value, change } }: { zoom: Zoom }) {
  return (
    <fieldset className={classes.zoom} aria-label="Zoom">
      <UnstyledButton className={classes.button} aria-label="Kleiner" onClick={() => change(smallerZoom(value))}>
        <IconMinus size={18} />
      </UnstyledButton>
      <UnstyledButton
        className={`${classes.button} ${classes.value} mono`}
        aria-label={`Zoom ${format(value)}, zurück auf 1×`}
        onClick={() => change(1)}
      >
        {format(value)}
      </UnstyledButton>
      <UnstyledButton className={classes.button} aria-label="Größer" onClick={() => change(largerZoom(value))}>
        <IconPlus size={18} />
      </UnstyledButton>
    </fieldset>
  )
}
