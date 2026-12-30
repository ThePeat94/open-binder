import type { Binder } from '../../shared/collections.ts'
import { addGaps, toGroups } from './layout.ts'
import { t } from './messages.ts'
import { layPages, sheetOf } from './pages.ts'
import { cardIn } from './pockets.ts'

export type PagePlace = {
  /** Only when there is more than one. */
  binder?: number
  sheet: number
  isBack: boolean
}
export type Place = PagePlace & {
  /** In all binders together. */
  page: number
  pocket: number
}

export const describePage = ({ binder, sheet, isBack }: PagePlace) =>
  isBack ? t.backSide(sheet, binder) : t.frontSide(sheet, binder)
export const describePlace = (place: Place) => t.pocket(describePage(place), place.pocket)

/** Where every entry of the binder is, by its ID. It is the first pocket when its copies have several. */
export function findPlaces(binder: Binder): Map<number, Place | 'bulk'> {
  const { columns, rows, sheets, newPages, eachCopy, entries } = binder
  const groups = addGaps(toGroups(binder, eachCopy), binder, binder, () => undefined)
  const cards = groups.map((group) => group.cards)
  const { pages } = layPages(cards, columns * rows, newPages)
  const pagesPerBinder = sheets ? 2 * sheets : pages.length
  const places = new Map<number, Place | 'bulk'>(entries.map(({ id }) => [id, 'bulk']))
  for (const [index, page] of pages.entries()) {
    const binderNumber = Math.floor(index / pagesPerBinder) + 1
    for (const [at, pocket] of page.entries()) {
      const id = cardIn(pocket)?.entryId
      if (id === undefined || places.get(id) !== 'bulk') continue
      places.set(id, {
        ...(pages.length > pagesPerBinder && { binder: binderNumber }),
        ...sheetOf((index % pagesPerBinder) + 1),
        page: index + 1,
        pocket: at + 1,
      })
    }
  }
  return places
}
