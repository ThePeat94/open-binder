import { Loader, Tooltip, UnstyledButton } from '@mantine/core'
import { IconArrowBackUp, IconChevronDown } from '@tabler/icons-react'
import { useState } from 'react'
import { describeCopyShort, formatPrice } from '../../format.ts'
import classes from './LatestCard.module.css'
import { t } from './messages.ts'
import { PrintingChoice } from './PrintingChoice.tsx'
import type { ScannedCard, SessionRow } from './session.ts'

type Props = {
  row: SessionRow | undefined
  /** Shown until the first card is found. */
  hint?: string
  onUndo: (row: SessionRow) => void
  isUndoing: boolean
  onChoosePrinting: (row: SessionRow, printing: ScannedCard, quantity: number) => void
}

export function LatestCard({ row, hint, onUndo, isUndoing, onChoosePrinting }: Props) {
  const [toggled, setToggled] = useState<SessionRow | null>(null)
  if (!row) {
    return (
      <div className={classes.latest}>
        <div role="status" className={classes.text} />
        <p className={classes.hint}>{hint}</p>
      </div>
    )
  }
  const hasChoice = row.printings.length > 1
  const isToggled = toggled === row
  const isOpen = hasChoice && (row.isCertain ? isToggled : !isToggled)
  return (
    <>
      <div className={classes.latest}>
        <div role="status" className={classes.text}>
          <span className={classes.title}>
            <span className={classes.name}>
              {row.quantity > 1 && <span className="numbers">{row.quantity}× </span>}
              {row.card.name}
            </span>
            <span className="numbers">{formatPrice(row.price)}</span>
          </span>
          <span className={classes.details}>
            {!row.isCertain && <strong className={classes.guess}>{t.printingGuessed} </strong>}
            {row.card.setCode.toUpperCase()} #{row.card.collectorNumber}, {describeCopyShort(row.copy)}
          </span>
        </div>
        {hasChoice && (
          <Tooltip label={t.otherPrinting}>
            <UnstyledButton
              className={classes.action}
              aria-label={t.otherPrinting}
              aria-expanded={isOpen}
              onClick={() => setToggled(isToggled ? null : row)}
            >
              <IconChevronDown size={22} />
            </UnstyledButton>
          </Tooltip>
        )}
        <Tooltip label={t.undo}>
          <UnstyledButton
            className={classes.action}
            aria-label={t.undo}
            disabled={isUndoing}
            onClick={() => onUndo(row)}
          >
            {isUndoing ? <Loader size={18} color="currentColor" /> : <IconArrowBackUp size={22} />}
          </UnstyledButton>
        </Tooltip>
      </div>
      {isOpen && <PrintingChoice row={row} onChoose={(printing) => onChoosePrinting(row, printing, 1)} />}
    </>
  )
}
