import { UnstyledButton } from '@mantine/core'
import { IconMinus, IconPlus } from '@tabler/icons-react'
import { locale } from '../../i18n.ts'
import { t } from './messages.ts'
import classes from './ZoomControl.module.css'
import { largerZoom, smallerZoom, type Zoom } from './zoom.ts'

const format = (zoom: number) => `${zoom.toLocaleString(locale, { maximumFractionDigits: 2 })}×`

export function ZoomControl({ zoom: { value, change } }: { zoom: Zoom }) {
  return (
    <fieldset className={classes.zoom} aria-label={t.zoom}>
      <UnstyledButton className={classes.button} aria-label={t.zoomOut} onClick={() => change(smallerZoom(value))}>
        <IconMinus size={18} />
      </UnstyledButton>
      <UnstyledButton
        className={`${classes.button} ${classes.value} numbers`}
        aria-label={t.resetZoom(format(value))}
        onClick={() => change(1)}
      >
        {format(value)}
      </UnstyledButton>
      <UnstyledButton className={classes.button} aria-label={t.zoomIn} onClick={() => change(largerZoom(value))}>
        <IconPlus size={18} />
      </UnstyledButton>
    </fieldset>
  )
}
