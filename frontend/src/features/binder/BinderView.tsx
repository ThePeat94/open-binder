import { Select } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import { useEffect, useMemo, useRef } from 'react'
import type { CollectionColor } from '../../shared/collections.ts'
import classes from './BinderView.module.css'
import { Dividers } from './Dividers.tsx'
import { t } from './messages.ts'
import { OpenBinder } from './OpenBinder.tsx'
import { PageSlider } from './PageSlider.tsx'
import { PocketPage } from './PocketPage.tsx'
import { fillBinders, fitPages, layPages, sheetOf } from './pages.ts'
import { describePage } from './places.ts'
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
  /** How many each binder has. Zero is one binder that is as thick as necessary. */
  sheets: number
  newPages: boolean
  /** Under this name the device remembers the open page. */
  placeKey: string
  selectedId: string
  /** The binder opens where this card is and marks it. */
  wantedId?: string
  onOpen: (cardId: string) => void
  /** Learns the unknown gaps on the open pages and on those after the next turn. */
  onNear?: (gaps: UnknownGap[]) => void
}

export function BinderView(props: Props) {
  const { name, color, facts, groups, columns, rows, sheets, newPages, placeKey, onOpen, onNear } = props
  const { selectedId, wantedId = '' } = props
  const { ref, width, height } = useElementSize()
  const chooser = useRef<HTMLInputElement>(null)
  const { card, isSpread } = fitPages({ width, height }, columns, rows)
  const { pages, starts } = useMemo(() => {
    const cards = groups.map((group) => group.cards)
    const laid = layPages(cards, columns * rows, newPages)
    return { ...laid, pages: fillBinders(laid.pages, columns * rows, sheets) }
  }, [groups, columns, rows, sheets, newPages])
  const pagesPerBinder = sheets ? 2 * sheets : pages.length
  const binders = pages.length / pagesPerBinder

  const { shown, before, pagesInBinder, goToPage, ...leafing } = useLeafing({
    pages: pages.length,
    pagesPerBinder,
    isSpread,
    width,
    placeKey,
    hasArrowKeys: !selectedId,
  })

  const open = shown.filter((page) => page > 0 && page <= pagesInBinder).map((page) => before + page)
  const number = binders > 1 ? leafing.binder + 1 : undefined
  const describe = (page: number) => describePage({ ...sheetOf(page), ...(number && { binder: number }) })

  const turnToCard = (id: string) => {
    if (!id) return
    const has = (page: number) => pages[page - 1]?.some((pocket) => cardIn(pocket)?.card.id === id)
    if (open.some(has)) return
    const page = pages.findIndex((_, index) => has(index + 1))
    if (page >= 0) goToPage(page + 1)
  }
  // Also when the arrow keys lead to the next card, or when the open card leaves room for only one page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: turning the page must not lead back to the open card
  useEffect(() => turnToCard(selectedId), [selectedId, isSpread, pages.length])
  const isMeasured = width > 0
  // biome-ignore lint/correctness/useExhaustiveDependencies: only once, from then on the user turns the pages
  useEffect(() => {
    if (isMeasured && !selectedId) turnToCard(wantedId)
  }, [wantedId, isMeasured])

  const [first = 1, last = first] = open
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
      <div className={classes.tabs}>
        {number && (
          <Select
            className={classes.binders}
            ref={chooser}
            aria-label={t.chooseBinder}
            data={Array.from({ length: binders }, (_, index) => ({
              value: `${index}`,
              label: t.binderNumber(index + 1),
            }))}
            value={`${leafing.binder}`}
            allowDeselect={false}
            onChange={(chosen) => {
              goToPage(Number(chosen) * pagesPerBinder + 1)
              // The arrow keys turn the pages again.
              chooser.current?.blur()
            }}
          />
        )}
        {starts.length > 1 && (
          <Dividers
            groups={groups.flatMap((group, index) => (starts[index] ? { ...group, page: starts[index] } : []))}
            lastPage={last}
            onChoose={goToPage}
          />
        )}
      </div>
      <div ref={ref} className={classes.table} {...leafing.handlers}>
        {width > 0 && (
          <OpenBinder
            key={leafing.binder}
            color={color}
            columns={columns}
            rows={rows}
            card={card}
            isSpread={isSpread}
            describe={describe}
            pages={pagesInBinder}
            shown={shown}
            moving={leafing.moving}
            isDragged={leafing.isDragged}
            onTurned={leafing.onTurned}
            title={
              <>
                <h2>{name}</h2>
                {[
                  ...facts,
                  ...(number ? [t.numberOf(number, binders)] : []),
                  t.size(Math.ceil(pagesInBinder / 2), columns * rows),
                ].map((fact) => (
                  <p key={fact}>{fact}</p>
                ))}
              </>
            }
            renderPage={(page) => (
              <PocketPage
                place={describe(page)}
                pockets={pages[before + page - 1] ?? []}
                selectedId={selectedId || wantedId}
                onOpen={onOpen}
              />
            )}
          />
        )}
      </div>
      <PageSlider
        turns={leafing.current}
        lastTurn={leafing.last}
        describe={(turns) => describePages(leafing.pagesAfter(turns), pagesInBinder)}
        onChange={leafing.goTo}
        previous={leafing.previous}
        next={leafing.next}
      />
    </div>
  )
}

function describePages(beside: number[], pages: number): string {
  const [first = 1, second] = beside.filter((page) => page > 0 && page <= pages)
  const { sheet, isBack } = sheetOf(first)
  const sheets = Math.ceil(pages / 2)
  if (second) return t.sheetsOf(sheet, sheet + 1, sheets)
  return isBack ? t.backOf(sheet, sheets) : t.frontOf(sheet, sheets)
}
