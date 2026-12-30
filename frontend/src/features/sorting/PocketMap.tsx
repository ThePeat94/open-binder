import classes from './PocketMap.module.css'

type Props = {
  columns: number
  rows: number
  /** The first one is 1. */
  pocket: number
  /** How many pockets are meant, one after the other. */
  count: number
}

/** In pixels. */
const ROOM = { width: 46, height: 56 }
const CARD_RATIO = 488 / 680

/** A tiny page of the binder on which the right pocket shines. The number stands beside it as text. */
export function PocketMap({ columns, rows, pocket, count }: Props) {
  const width = Math.floor(Math.min(ROOM.width / columns, (ROOM.height / rows) * CARD_RATIO))
  return (
    <span className={classes.page} style={{ gridTemplateColumns: `repeat(${columns}, ${width}px)` }} aria-hidden>
      {Array.from({ length: columns * rows }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a pocket stays where it is
        <span key={index} data-wanted={(index + 1 >= pocket && index + 1 < pocket + count) || undefined} />
      ))}
    </span>
  )
}
