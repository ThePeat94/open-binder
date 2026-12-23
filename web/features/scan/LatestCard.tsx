import { Loader, Tooltip, UnstyledButton } from '@mantine/core'
import { IconArrowBackUp } from '@tabler/icons-react'
import { describeCopyShort, formatPrice } from '../../format.ts'
import classes from './LatestCard.module.css'
import type { SessionRow } from './session.ts'

type Props = {
  row: SessionRow | undefined
  /** Shown until the first card is found. */
  hint?: string
  onUndo: (row: SessionRow) => void
  isUndoing: boolean
}

export function LatestCard({ row, hint, onUndo, isUndoing }: Props) {
  return (
    <div className={classes.latest}>
      <div role="status" className={classes.text}>
        {row && (
          <>
            <span className={classes.title}>
              <span className={classes.name}>
                {row.quantity > 1 && <span className="mono">{row.quantity}× </span>}
                {row.card.name}
              </span>
              <span className="mono">{formatPrice(row.price)}</span>
            </span>
            <span className={classes.details}>
              {!row.isCertain && <strong className={classes.guess}>Druck geraten: </strong>}
              {row.card.setCode.toUpperCase()} #{row.card.collectorNumber}, {describeCopyShort(row.copy)},{' '}
              {row.collectionName}
            </span>
          </>
        )}
      </div>
      {row ? (
        <Tooltip label="Rückgängig">
          <UnstyledButton
            className={classes.undo}
            aria-label="Rückgängig"
            disabled={isUndoing}
            onClick={() => onUndo(row)}
          >
            {isUndoing ? <Loader size={18} color="currentColor" /> : <IconArrowBackUp size={22} />}
          </UnstyledButton>
        </Tooltip>
      ) : (
        <p className={classes.hint}>{hint}</p>
      )}
    </div>
  )
}
