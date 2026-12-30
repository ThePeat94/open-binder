import { useElementSize } from '@mantine/hooks'
import { useEffect, useMemo } from 'react'
import type { CollectionColor } from '../../shared/collections.ts'
import classes from './BinderView.module.css'
import { Dividers } from './Dividers.tsx'
import { t } from './messages.ts'
import { OpenBinder } from './OpenBinder.tsx'
import { PageSlider } from './PageSlider.tsx'
import { PocketPage } from './PocketPage.tsx'
import { fitPages, layPages } from './pages.ts'
import { cardIn, type Pocket, type UnknownGap } from './pockets.ts'
import { useLeafing } from './useLeafing.ts'

export type Group = {
  key: string
  label: string
  color?: string | undefined
  /** How complete the group is. */
  progress?: string | undefined
  cards: Pocket[]
}

type Props = {
  name: string
  color: CollectionColor
  /** Inside the cover, below the name. */
  facts: string[]
  groups: Group[]
  columns: number
  rows: number
  newPages: boolean
  /** Under this name the device remembers the open page. */
  placeKey: string
  selectedId: string
  onOpen: (cardId: string) => void
  /** Learns the unknown gaps on the open pages and on those after the next turn. */
  onNear?: (gaps: UnknownGap[]) => void
}

export function BinderView(props: Props) {
  const { name, color, facts, groups, columns, rows, newPages, placeKey, selectedId, onOpen, onNear } = props
  const { ref, width, height } = useElementSize()
  const { card, isSpread } = fitPages({ width, height }, columns, rows)
  const { pages, starts } = useMemo(() => {
    const cards = groups.map((group) => group.cards)
    const laid = layPages(cards, columns * rows, newPages)
    return laid.pages.length ? laid : { pages: [Array<null>(columns * rows).fill(null)], starts: [] }
  }, [groups, columns, rows, newPages])

  const { shown, goToPage, ...leafing } = useLeafing({
    pages: pages.length,
    isSpread,
    width,
    placeKey,
    hasArrowKeys: !selectedId,
  })

  // Also when the arrow keys lead to the next card, or when the open card leaves room for only one page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: turning the page must not lead back to the open card
  useEffect(() => {
    if (!selectedId) return
    const has = (page: number) => pages[page - 1]?.some((pocket) => cardIn(pocket)?.card.id === selectedId)
    if (!shown.some(has)) {
      const page = pages.findIndex((_, index) => has(index + 1))
      if (page >= 0) goToPage(page + 1)
    }
  }, [selectedId, isSpread, pages])

  const [first = 0, last = first] = shown
  useEffect(() => {
    for (const page of [first - 2, first - 1, last + 1, last + 2]) {
      for (const image of (pages[page - 1] ?? []).map((pocket) => cardIn(pocket)?.card.image))
        if (image) new Image().src = image
    }
  }, [pages, first, last])

  // biome-ignore lint/correctness/useExhaustiveDependencies: only when other pockets are near
  useEffect(() => {
    const near = pages.slice(Math.max(first - 3, 0), last + 2).flat()
    onNear?.(near.flatMap((pocket) => (pocket && !('card' in pocket) ? pocket : [])))
  }, [pages, first, last])

  return (
    <div className={classes.binder}>
      {starts.length > 1 && (
        <Dividers
          groups={groups.flatMap((group, index) => (starts[index] ? { ...group, page: starts[index] } : []))}
          lastPage={last}
          onChoose={goToPage}
        />
      )}
      <div ref={ref} className={classes.table} {...leafing.handlers}>
        {width > 0 && (
          <OpenBinder
            color={color}
            columns={columns}
            rows={rows}
            card={card}
            isSpread={isSpread}
            pages={pages.length}
            shown={shown}
            moving={leafing.moving}
            isDragged={leafing.isDragged}
            onTurned={leafing.onTurned}
            title={
              <>
                <h2>{name}</h2>
                {[...facts, t.size(pages.length, columns * rows)].map((fact) => (
                  <p key={fact}>{fact}</p>
                ))}
              </>
            }
            renderPage={(page) => (
              <PocketPage page={page} pockets={pages[page - 1] ?? []} selectedId={selectedId} onOpen={onOpen} />
            )}
          />
        )}
      </div>
      <PageSlider
        turns={leafing.current}
        lastTurn={leafing.last}
        describe={(turns) => describePages(leafing.pagesAfter(turns), pages.length)}
        onChange={leafing.goTo}
        previous={leafing.previous}
        next={leafing.next}
      />
    </div>
  )
}

function describePages(beside: number[], pages: number): string {
  const [first = 1, second = first] = beside.filter((page) => page > 0 && page <= pages)
  return `${first === second ? t.page(first) : t.pages(first, second)} ${t.ofPages(pages)}`
}
