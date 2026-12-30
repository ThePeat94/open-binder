import type { CSSProperties, ReactNode } from 'react'
import type { CollectionColor } from '../../shared/collections.ts'
import classes from './OpenBinder.module.css'
import { EDGE, GAP, MARGIN, SPINE } from './pages.ts'
import type { Turn } from './useLeafing.ts'

type Props = {
  color: CollectionColor
  columns: number
  rows: number
  /** The width of a card in pixels. Everything else follows from it. */
  card: number
  isSpread: boolean
  /** What a page is called, for example "Sheet 5 back". */
  describe: (page: number) => string
  /** How many pages there are. Before and after them is the lining of the cover. */
  pages: number
  shown: number[]
  moving: Turn | null
  isDragged: boolean
  onTurned: () => void
  /** Stands on the lining before the first page. */
  title: ReactNode
  renderPage: (page: number) => ReactNode
}

export function OpenBinder(props: Props) {
  const { color, columns, rows, card, isSpread, describe, pages, shown, moving, isDragged, onTurned, title } = props
  const sheets = moving ? [...moving.lower, ...moving.upper] : shown
  const front = moving?.lower.at(-1)
  const back = isSpread ? moving?.upper[0] : undefined
  return (
    <div
      className={classes.cover}
      data-color={color}
      data-spread={isSpread || undefined}
      style={{
        '--columns': columns,
        '--rows': rows,
        '--card': `${card}px`,
        '--gap': `${GAP}px`,
        '--margin': `${MARGIN}px`,
        '--spine': `${SPINE}px`,
        '--edge': `${EDGE}px`,
      }}
    >
      {sheets.map((page, index) => {
        const isPage = page > 0 && page <= pages
        return (
          <section
            key={page}
            className={classes.sheet}
            data-side={isSpread && index % 2 === 0 ? 'left' : 'right'}
            aria-label={isPage ? describe(page) : undefined}
            onAnimationEnd={onTurned}
            {...(moving && page === front && turning(moving, 0, isDragged))}
            {...(moving && page === back && turning(moving, 180, isDragged))}
          >
            {isPage ? props.renderPage(page) : <div className={classes.lining}>{page === 0 && title}</div>}
          </section>
        )
      })}
      <div className={classes.rings} aria-hidden>
        <span />
        <span />
        <span />
      </div>
    </div>
  )
}

/** The front begins on the right, the back of the same sheet on the left. */
function turning({ from, to }: Turn, start: 0 | 180, isDragged: boolean) {
  const angle = (at: number) => `${start - at * 180}deg`
  const style: CSSProperties = isDragged
    ? { transform: `rotateY(${angle(from)})` }
    : { '--from': angle(from), '--to': angle(to) }
  return { 'data-turning': isDragged ? 'by hand' : 'by itself', style }
}
