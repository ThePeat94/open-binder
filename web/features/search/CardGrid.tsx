import type { ReactNode } from 'react'
import type { CardSummary } from '../../../shared/api.ts'
import { CardImage } from '../../components/CardImage.tsx'
import classes from './CardGrid.module.css'

export type GridItem = {
  key: string | number
  card: CardSummary
  count: number
  /** Shown on the right below the card, usually the price. */
  note: ReactNode
  dimmed?: boolean
  action?: ReactNode
}
type Props = { items: GridItem[]; selectedId: string; onSelect: (id: string) => void }

export function CardGrid({ items, selectedId, onSelect }: Props) {
  return (
    <ul className={classes.grid}>
      {items.map(({ key, card, count, note, dimmed, action }) => (
        <li key={key} className={classes.item} data-dimmed={dimmed || undefined}>
          <button
            type="button"
            className={classes.button}
            aria-current={card.id === selectedId ? 'true' : undefined}
            data-card={card.id}
            onClick={() => onSelect(card.id)}
          >
            <CardImage src={card.image} card={card} />
            <span className={classes.caption}>
              {count > 0 && <span className={classes.count}>{count}×</span>}
              <span className={classes.name}>{card.name}</span>
              <span className={`${classes.note} mono`}>{note}</span>
            </span>
          </button>
          {action && <span className={classes.action}>{action}</span>}
        </li>
      ))}
    </ul>
  )
}
