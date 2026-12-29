import { useClickOutside } from '@mantine/hooks'
import { Link } from '@tanstack/react-router'
import type { MouseEvent } from 'react'
import { onHover } from './hover.ts'
import classes from './ShareRing.module.css'
import type { Slice } from './shares.ts'

const SIZE = 200
const WIDTH = 26
const RADIUS = (SIZE - WIDTH) / 2
/** Two pixels, in percent of the ring. */
const GAP = 100 / (Math.PI * RADIUS)

type Props = {
  slices: Slice[]
  /** The ids of the collections that stand out. */
  highlighted: number[]
  onHighlight: (ids: number[]) => void
  /** Both are shown in the middle. */
  amount: string
  label: string
}

/** Screen readers and the keyboard use the list instead, which says the same. */
export function ShareRing({ slices, highlighted, onHighlight, amount, label }: Props) {
  const ref = useClickOutside(() => onHighlight([]))
  const gap = slices.length > 1 ? GAP / 2 : 0
  return (
    <div ref={ref} className={classes.ring} aria-hidden>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} strokeWidth={WIDTH} aria-hidden="true">
        {slices.length === 0 && <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} />}
        {slices.map(({ color, ids, start, end }) => {
          const [id, ...others] = ids
          const isHighlighted = ids.some((id) => highlighted.includes(id))
          const slice = {
            className: classes.slice,
            style: { stroke: color },
            'data-dimmed': (highlighted.length > 0 && !isHighlighted) || undefined,
            children: <path d={arc(start + gap, end - gap)} />,
            ...onHover((isOver) => onHighlight(isOver ? ids : [])),
            /** The first tap of a finger only shows which collection it is. */
            onClick(event: MouseEvent) {
              const { pointerType } = event.nativeEvent as PointerEvent
              if (isHighlighted || pointerType !== 'touch') return
              event.preventDefault()
              onHighlight(ids)
            },
          }
          return others.length ? (
            <g key={color} {...slice} />
          ) : (
            <Link
              key={color}
              tabIndex={-1}
              to="/collections/$collectionId"
              params={{ collectionId: String(id) }}
              {...slice}
            />
          )
        })}
      </svg>
      <p className={classes.middle}>
        <strong>{amount}</strong>
        <span>{label}</span>
      </p>
    </div>
  )
}

/** Two halves, because a single arc cannot be a full circle. */
function arc(start: number, end: number): string {
  const at = (percent: number) => {
    const angle = (percent / 50) * Math.PI
    return `${(SIZE / 2 + RADIUS * Math.sin(angle)).toFixed(2)} ${(SIZE / 2 - RADIUS * Math.cos(angle)).toFixed(2)}`
  }
  const to = (percent: number) => `A${RADIUS} ${RADIUS} 0 0 1 ${at(percent)}`
  return `M${at(start)}${to((start + end) / 2)}${to(end)}`
}
