export type Page<Item> = (Item | null)[]
export type Pages<Item> = {
  pages: Page<Item>[]
  /** The page on which each group starts. The first page is 1. */
  starts: number[]
}

/** Puts the cards of all groups into pockets, one after the other. Null is an empty pocket. */
export function layPages<Item>(groups: Item[][], pocketsPerPage: number, newPages: boolean): Pages<Item> {
  const pages: Page<Item>[] = []
  const starts: number[] = []
  let free = 0
  for (const items of groups) {
    if (newPages) free = 0
    for (const [index, item] of items.entries()) {
      if (free === 0) {
        pages.push(Array(pocketsPerPage).fill(null))
        free = pocketsPerPage
      }
      if (index === 0) starts.push(pages.length)
      const page = pages.at(-1)
      if (page) page[pocketsPerPage - free] = item
      free -= 1
    }
  }
  return { pages, starts }
}

/** Adds empty pages until every binder has all its sheets. Without a number of sheets there is only one binder. */
export function fillBinders<Item>(pages: Page<Item>[], pocketsPerPage: number, sheets: number): Page<Item>[] {
  const wanted = sheets ? Math.max(Math.ceil(pages.length / (2 * sheets)), 1) * 2 * sheets : Math.max(pages.length, 1)
  return [...pages, ...Array.from({ length: wanted - pages.length }, () => Array<null>(pocketsPerPage).fill(null))]
}

/** The first page is the front of the first sheet, the second page is its back. */
export const sheetOf = (page: number) => ({ sheet: Math.ceil(page / 2), isBack: page % 2 === 0 })

/** As in a real binder, the first page is on the right with the cover (page 0) beside it. */
export const pagesBeside = (page: number, isSpread: boolean): number[] =>
  isSpread ? [page - (page % 2), page - (page % 2) + 1] : [Math.max(page, 1)]

/** How often the user has to turn a page to get there from the start. */
export const turnsTo = (page: number, isSpread: boolean) => (isSpread ? Math.floor(page / 2) : Math.max(page, 1) - 1)
export const pageAfter = (turns: number, isSpread: boolean) => (isSpread ? turns * 2 : turns + 1)

/** In pixels, as in the stylesheet. */
export const GAP = 6
export const MARGIN = 14
export const SPINE = 30
export const EDGE = 9
const CARD_RATIO = 488 / 680
const SMALLEST_CARD = 68
/** Two pages are worth it as long as their cards do not get much smaller than on one. */
const WORTH_IT = 0.65

type Size = { width: number; height: number }

/** How wide a card can be, and whether there is room for two pages beside each other. */
export function fitPages(room: Size, columns: number, rows: number): { card: number; isSpread: boolean } {
  const high = ((room.height - 2 * EDGE - 2 * MARGIN - (rows - 1) * GAP) / rows) * CARD_RATIO
  const cardOn = (pages: number) => {
    const page = (room.width - 2 * EDGE - SPINE) / pages
    const wide = (page - 2 * MARGIN - (columns - 1) * GAP) / columns
    // On a phone that lies on its side the page is higher than the screen.
    return Math.floor(Math.min(wide, Math.max(high, SMALLEST_CARD)))
  }
  const [one, two] = [cardOn(1), cardOn(2)]
  return two >= one * WORTH_IT ? { card: two, isSpread: true } : { card: one, isSpread: false }
}
