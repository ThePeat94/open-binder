import { Tooltip, UnstyledButton } from '@mantine/core'
import { IconArrowBackUp, IconChevronDown } from '@tabler/icons-react'
import { useState } from 'react'
import { CardName } from '../../components/CardName.tsx'
import { CardThumb } from '../../components/CardThumb.tsx'
import { formatPrice, printingCode } from '../../format.ts'
import { KindSwitch } from './KindSwitch.tsx'
import classes from './LatestCard.module.css'
import { t } from './messages.ts'
import { PrintingChoice } from './PrintingChoice.tsx'
import { isPrintingOpen, priceOf, type SessionRow } from './rows.ts'
import type { ScanResults } from './useScanResults.ts'

export function LatestCard({ results }: { results: ScanResults }) {
  const [row] = results.rows
  const [toggled, setToggled] = useState<SessionRow | null>(null)
  if (!row) return <div role="status" />
  const isUnread = isPrintingOpen(row)
  const hasChoice = row.printings.length > 1 && !isUnread
  const isExpanded = hasChoice && toggled === row
  return (
    <>
      <div className={classes.latest}>
        <span key={row.id} className={classes.thumb}>
          <CardThumb src={row.card.thumb} />
        </span>
        <div role="status" className={classes.text}>
          <span className={classes.name}>
            {row.quantity > 1 && <span className="numbers">{row.quantity}× </span>}
            <CardName card={row.card} />
          </span>
          <span className={classes.details}>
            <span className={classes.printing}>
              {isUnread ? t.readingNumber : `${printingCode(row.card)}, ${row.card.setName}`}
            </span>
            {!isUnread && <span className={`${classes.price} numbers`}>{formatPrice(priceOf(row))}</span>}
          </span>
        </div>
        {hasChoice && (
          <Tooltip label={t.otherPrinting}>
            <UnstyledButton
              className={classes.action}
              aria-label={t.otherPrinting}
              aria-expanded={isExpanded}
              onClick={() => setToggled(isExpanded ? null : row)}
            >
              <IconChevronDown size={22} />
            </UnstyledButton>
          </Tooltip>
        )}
        <Tooltip label={t.undo}>
          <UnstyledButton
            className={classes.action}
            aria-label={t.undo}
            onClick={() => results.undo(results.meant(row))}
          >
            <IconArrowBackUp size={22} />
          </UnstyledButton>
        </Tooltip>
      </div>
      {isExpanded && <PrintingChoice row={row} onChoose={(printing) => results.choosePrinting(row, printing, 1)} />}
      <div className={classes.kind}>
        <KindSwitch
          row={row}
          languages={results.languagesFor(row)}
          onChange={results.changeCopies}
          meant={results.meant}
        />
      </div>
    </>
  )
}
