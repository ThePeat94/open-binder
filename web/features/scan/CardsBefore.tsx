import type { Language } from '../../../shared/collections.ts'
import { CardName } from '../../components/CardName.tsx'
import { CardThumb } from '../../components/CardThumb.tsx'
import classes from './CardsBefore.module.css'
import { KindSwitch } from './KindSwitch.tsx'
import { t } from './messages.ts'
import type { OwnKind, SessionRow } from './session.ts'

type Props = {
  /** The latest card first. It is shown at the bottom, closest to the thumb. */
  rows: SessionRow[]
  languagesFor: (row: SessionRow, count: number) => Language[]
  onChangeKind: (row: SessionRow, change: Partial<OwnKind>) => void
  meant: (row: SessionRow) => SessionRow
}

const LANGUAGES_WITH_SPACE = 2

/** Small bars for the cards that have just been scanned, for whoever is slower than the pile. */
export function CardsBefore({ rows, languagesFor, onChangeKind, meant }: Props) {
  if (!rows.length) return null
  return (
    <ul className={classes.cards} aria-label={t.cardsBefore}>
      {rows.map((row) => (
        <li key={row.id} className={classes.card}>
          <span className={classes.thumb}>
            <CardThumb src={row.card.thumb} />
          </span>
          <span className={classes.name}>
            {row.quantity > 1 && <span className="numbers">{row.quantity}× </span>}
            <CardName card={row.card} />
          </span>
          <KindSwitch
            row={row}
            languages={languagesFor(row, LANGUAGES_WITH_SPACE)}
            onChange={onChangeKind}
            meant={meant}
            isSmall
          />
        </li>
      ))}
    </ul>
  )
}
