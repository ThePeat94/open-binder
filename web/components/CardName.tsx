import type { CardNames } from '../format.ts'
import classes from './CardName.module.css'

/** The name printed on the card, followed by the name in the rules if that is another one. */
export function CardName({ card: { name, flavorName } }: { card: CardNames }) {
  if (!flavorName) return name
  return (
    <>
      {flavorName} <span className={classes.original}>({name})</span>
    </>
  )
}
