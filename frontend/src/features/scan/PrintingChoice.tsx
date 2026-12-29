import { UnstyledButton } from '@mantine/core'
import { fullName } from '../../format.ts'
import { t } from './messages.ts'
import classes from './PrintingChoice.module.css'
import type { ScannedCard, SessionRow } from './session.ts'

type Props = { row: SessionRow; onChoose: (printing: ScannedCard) => void }

/** Every printing with the picture of the scanned card. A tap corrects or confirms the current one. */
export function PrintingChoice({ row, onChoose }: Props) {
  return (
    <ul className={classes.printings} aria-label={t.printingsOf(fullName(row.card))}>
      {row.printings.map((printing) => (
        <li key={printing.id}>
          <UnstyledButton
            className={classes.printing}
            aria-pressed={printing.id === row.card.id}
            onClick={() => onChoose(printing)}
          >
            <span className={`${classes.number} numbers`}>
              {printing.setCode.toUpperCase()} #{printing.collectorNumber}
            </span>
            <span className={classes.set}>
              {printing.releasedAt.slice(0, 4)} {printing.setName}
            </span>
          </UnstyledButton>
        </li>
      ))}
    </ul>
  )
}
