import { type MouseEvent, memo, type ReactNode } from 'react'
import type { CardSummary } from '../../../shared/api.ts'
import { CardImage } from '../../components/CardImage.tsx'
import { CardName } from '../../components/CardName.tsx'
import { Mark } from '../../components/Mark.tsx'
import { useStable } from '../../useStable.ts'
import type { Selection } from '../collections/useSelection.ts'
import classes from './CardGrid.module.css'

export type GridItem = {
  key: string | number
  card: CardSummary
  count: number
  /** Shown below the name, usually the price. */
  note: ReactNode
  /** A second line below the card. */
  below?: ReactNode
  dimmed?: boolean
  /** A button beside the name. */
  action?: ReactNode
}
type Props = {
  items: GridItem[]
  selectedId: string
  onSelect: (id: string) => void
  /** For lists where cards can be selected to do something with all of them. */
  selection?: Selection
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
  const { key, card, count, note, below, dimmed, action } = item
  const isMarking = isMarked !== undefined
  const state = isMarking
    ? ({ role: 'checkbox', 'aria-checked': isMarked } as const)
    : ({ 'aria-current': isOpen ? 'true' : undefined } as const)
  return (
    <li className={classes.item} data-key={key} data-dimmed={dimmed || undefined} data-action={action ? '' : undefined}>
      <button
        type="button"
        {...state}
        className={classes.button}
        data-card={card.id}
        onClick={(event) => onPress(item, event)}
      >
        <CardImage src={card.image} card={card} />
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
