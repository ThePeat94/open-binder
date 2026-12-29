import type { ReactNode } from 'react'
import { type CardSummary, COLORS } from '../../../shared/api.ts'
import { CardImage } from '../../components/CardImage.tsx'
import { ManaSymbol } from '../../components/Mana.tsx'
import classes from './CardFan.module.css'

const SIZE = 5
/** The same in both designs, because the mat is. */
const PAPER = { W: '#f1ecc8', U: '#a6cbea', B: '#a99ca4', R: '#eb9a7e', G: '#97c6a2' }

/**
 * The latest cards as if someone held them in the hand, or one blank card for every color as long as there are none.
 * The list below the mat shows the same ones, so this is only a picture.
 */
export function CardFan({ cards }: { cards: CardSummary[] }) {
  const latest = cards
    .slice(0, SIZE)
    .toReversed()
    .map((card) => <CardImage key={card.id} src={card.image} card={card} />)
  const blank = COLORS.map((color) => (
    <span key={color} className={classes.blank} style={{ background: PAPER[color] }}>
      <ManaSymbol symbol={color} />
    </span>
  ))
  const shown: ReactNode[] = latest.length ? latest : blank
  return (
    <div className={classes.fan} data-blank={latest.length === 0 || undefined} aria-hidden>
      {shown.map((card, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the place in the hand is what the element stands for
        <span key={index} className={classes.card} style={{ '--place': index - (shown.length - 1) / 2 }}>
          {card}
        </span>
      ))}
    </div>
  )
}
