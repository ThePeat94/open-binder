import type { CardSummary } from '../../../shared/api.ts'
import { CardImage } from '../../components/CardImage.tsx'
import { formatPrice } from '../../format.ts'
import classes from './CardGrid.module.css'

type Props = { cards: CardSummary[]; selectedId: string; onSelect: (id: string) => void }

export function CardGrid({ cards, selectedId, onSelect }: Props) {
  return (
    <ul className={classes.grid}>
      {cards.map((card) => (
        <li key={card.id} className={classes.item}>
          <button
            type="button"
            className={classes.button}
            aria-current={card.id === selectedId ? 'true' : undefined}
            data-card={card.id}
            onClick={() => onSelect(card.id)}
          >
            <CardImage src={card.image} card={card} />
            <span className={classes.caption}>
              <span className={classes.name}>{card.name}</span>
              <span className={`${classes.price} mono`}>{formatPrice(card.price)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
