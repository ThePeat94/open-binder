import { type CardNames, namesOf } from '../format.ts'
import classes from './CardName.module.css'

/** The name printed on the card, followed by the name in the rules if that is another one. */
export function CardName({ card }: { card: CardNames }) {
  const { printed, original } = namesOf(card)
  if (!original) return printed
  return (
    <>
      {printed} <span className={classes.original}>({original})</span>
    </>
  )
}
