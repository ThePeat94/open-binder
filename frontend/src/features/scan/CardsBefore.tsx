import { CardName } from '../../components/CardName.tsx'
import { CardThumb } from '../../components/CardThumb.tsx'
import { formatPrice } from '../../format.ts'
import classes from './CardsBefore.module.css'
import { KindSwitch } from './KindSwitch.tsx'
import { t } from './messages.ts'
import { priceOf, type SessionRow } from './rows.ts'
import { valueSoundOf } from './sounds/choice.ts'
import type { ScanResults } from './useScanResults.ts'

type Props = {
  /** The latest card first. It is shown at the bottom, closest to the thumb. */
  rows: SessionRow[]
  results: ScanResults
}

const LANGUAGES_WITH_SPACE = 2

/**
 * Small bars for the cards that have just been scanned, for whoever is slower than the pile. The price tells which of
 * them a sound was about.
 */
export function CardsBefore({ rows, results }: Props) {
  if (!rows.length) return null
  return (
    <ul className={classes.cards} aria-label={t.cardsBefore}>
      {rows.map((row) => (
        <li key={row.id} className={classes.card}>
          <span className={classes.thumb}>
            <CardThumb src={row.card.thumb} />
          </span>
          <span className={classes.text}>
            <span className={classes.name}>
              {row.quantity > 1 && <span className="numbers">{row.quantity}× </span>}
              <CardName card={row.card} />
            </span>
            {valueSoundOf(row) && <span className="numbers">{formatPrice(priceOf(row))}</span>}
          </span>
          <KindSwitch
            row={row}
            languages={results.languagesFor(row, LANGUAGES_WITH_SPACE)}
            onChange={results.changeCopies}
            meant={results.meant}
            isSmall
          />
        </li>
      ))}
    </ul>
  )
}
