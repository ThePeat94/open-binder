import { type HTMLAttributes, type MouseEvent, memo, type ReactNode } from 'react'
import type { CardSummary } from '../shared/api.ts'
import { useStable } from '../useStable.ts'
import classes from './CardGrid.module.css'
import { CardImage } from './CardImage.tsx'
import { CardName } from './CardName.tsx'
import { EmptySleeve } from './EmptySleeve.tsx'
import { Mark } from './Mark.tsx'

export type GridItem = {
  key: string | number
  card: CardSummary
  count: number
  /** Shown below the name, usually the price. */
  note: ReactNode
  /** A second line below the card. */
  below?: ReactNode
  isMissing?: boolean
  /** A button beside the name. */
  action?: ReactNode
}
type Props = {
  items: GridItem[]
  selectedId: string
  onSelect: (id: string) => void
  /** For lists where cards can be selected to do something with all of them. */
  selection?: {
    /** The selected cards by their `key`, or null while cards open their details. */
    copies: ReadonlyMap<string, unknown> | null
    toggle: (key: string, isRange?: boolean) => void
    /** For the whole list, so that holding a card selects it. */
    hold: HTMLAttributes<HTMLElement>
  }
}

export function CardGrid({ items, selectedId, onSelect, selection }: Props) {
  const marked = selection?.copies
  const onPress = useStable((item: GridItem, event: MouseEvent) =>
    marked ? selection?.toggle(String(item.key), event.shiftKey) : onSelect(item.card.id),
  )
  return (
    <ul className={classes.grid} {...selection?.hold}>
      {items.map((item) => (
        <Tile
          key={item.key}
          item={item}
          isOpen={item.card.id === selectedId}
          isMarked={marked?.has(String(item.key))}
          onPress={onPress}
        />
      ))}
    </ul>
  )
}

type TileProps = {
  item: GridItem
  isOpen: boolean
  /** Undefined when cards cannot be selected at the moment. */
  isMarked: boolean | undefined
  onPress: (item: GridItem, event: MouseEvent) => void
}

const Tile = memo(function Tile({ item, isOpen, isMarked, onPress }: TileProps) {
  const { key, card, count, note, below, isMissing, action } = item
  const isMarking = isMarked !== undefined
  const picture = <CardImage src={card.image} card={card} />
  const state = isMarking
    ? ({ role: 'checkbox', 'aria-checked': isMarked } as const)
    : ({ 'aria-current': isOpen ? 'true' : undefined } as const)
  return (
    <li className={classes.item} data-key={key} data-action={action ? '' : undefined}>
      <button
        type="button"
        {...state}
        className={classes.button}
        data-card={card.id}
        onClick={(event) => onPress(item, event)}
      >
        {isMissing ? <EmptySleeve>{picture}</EmptySleeve> : picture}
        <span className={classes.caption}>
          {count > 0 && <span className={classes.count}>{count}×</span>}
          <span className={classes.name}>
            <CardName card={card} />
          </span>
          <span className={`${classes.note} numbers`}>{note}</span>
        </span>
        {below && <span className={classes.below}>{below}</span>}
        {isMarking && (
          <span className={classes.mark}>
            <Mark isSet={isMarked} />
          </span>
        )}
      </button>
      {action && <span className={classes.action}>{action}</span>}
    </li>
  )
})
