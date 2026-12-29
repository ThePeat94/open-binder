import type { CardSummary } from '../../../shared/api.ts'
import { CardImage } from '../../components/CardImage.tsx'
import classes from './CardFan.module.css'

const SIZE = 5

/** The latest cards as if someone held them in the hand. The list below the mat shows the same ones, so this is only a picture. */
export function CardFan({ cards }: { cards: CardSummary[] }) {
  const shown = cards.slice(0, SIZE).toReversed()
  return (
    <div className={classes.fan} aria-hidden>
      {shown.map((card, index) => (
        <span key={card.id} className={classes.card} style={{ '--place': index - (shown.length - 1) / 2 }}>
          <CardImage src={card.image} card={card} />
        </span>
      ))}
    </div>
  )
}
