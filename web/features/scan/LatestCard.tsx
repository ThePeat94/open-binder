import { Button } from '@mantine/core'
import { IconArrowBackUp } from '@tabler/icons-react'
import { describeCopyShort, formatPrice } from '../../format.ts'
import classes from './LatestCard.module.css'
import type { SessionRow } from './session.ts'

type Props = { row: SessionRow | undefined; onUndo: (row: SessionRow) => void; isUndoing: boolean }

export function LatestCard({ row, onUndo, isUndoing }: Props) {
  return (
    <div className={classes.latest}>
      <div role="status" className={classes.text}>
        {row && (
          <>
            <span className={classes.name}>
              {row.quantity > 1 && <span className="mono">{row.quantity}× </span>}
              {row.card.name}
            </span>
            <span className={classes.details}>
              <span className="mono">{formatPrice(row.price)}</span> · {row.card.setCode.toUpperCase()} #
              {row.card.collectorNumber}, {describeCopyShort(row.copy)}
            </span>
            {!row.isCertain && (
              <span className={classes.details}>Druck geraten, das Kleingedruckte war nicht lesbar.</span>
            )}
          </>
        )}
      </div>
      {row && (
        <Button
          h={44}
          variant="default"
          leftSection={<IconArrowBackUp size={18} />}
          loading={isUndoing}
          onClick={() => onUndo(row)}
        >
          Rückgängig
        </Button>
      )}
    </div>
  )
}
