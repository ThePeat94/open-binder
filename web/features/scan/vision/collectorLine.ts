import { projectionOnto, type Quad, quadOf, type Region } from '../../../../shared/scan/geometry.ts'
import type { Pixels } from '../../../../shared/scan/hash.ts'

export type LineStyle = 'corner' | 'bottom'

/** Since July 2014 number, set and language stand in the bottom left corner, before that only the number at the bottom. */
const CORNER_LINE_SINCE = '2014-07-01'
const NUMBERED_SINCE = '1998-06-01'
const AREA: Record<LineStyle, Region> = {
  corner: { left: 0.035, top: 0.922, right: 0.33, bottom: 0.985 },
  bottom: { left: 0.05, top: 0.93, right: 0.95, bottom: 0.985 },
}
/** Width of the whole card in the picture for the text recognition: capital letters become about 30 pixels high. */
const CARD_WIDTH = 1600
const CARD_HEIGHT = Math.round((CARD_WIDTH * 88) / 63)

export function lineStylesOf(releaseDates: string[]): LineStyle[] {
  const styles: LineStyle[] = []
  if (releaseDates.some((date) => date >= CORNER_LINE_SINCE)) styles.push('corner')
  if (releaseDates.some((date) => date >= NUMBERED_SINCE && date < CORNER_LINE_SINCE)) styles.push('bottom')
  return styles
}

/** Cuts out the small print at the bottom of the card, straightened and as dark text on white. */
export function cutCollectorLine(photo: Pixels, card: Quad, style: LineStyle): Pixels {
  const area = AREA[style]
  const width = Math.round((area.right - area.left) * CARD_WIDTH)
  const height = Math.round((area.bottom - area.top) * CARD_HEIGHT)
  const light = straighten(photo, quadOf(projectionOnto(card), area), width, height)
  const sorted = light.toSorted()
  const share = (part: number) => sorted[Math.floor(part * (sorted.length - 1))] as number
  const darkest = share(0.02)
  const brightest = share(0.98)
  const isLightOnDark = share(0.5) < (darkest + brightest) / 2
  const range = Math.max(1, brightest - darkest)
  const data = new Uint8ClampedArray(width * height * 4)
  light.forEach((value, index) => {
    const level = ((value - darkest) / range) * 255
    data.fill(isLightOnDark ? 255 - level : level, index * 4, index * 4 + 3)
    data[index * 4 + 3] = 255
  })
  return { data, width, height }
}

function straighten({ data, width, height }: Pixels, area: Quad, columns: number, rows: number): Float32Array {
  const project = projectionOnto(area)
  const brightness = (x: number, y: number) => {
    const at = (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4
    return (data[at] as number) * 0.299 + (data[at + 1] as number) * 0.587 + (data[at + 2] as number) * 0.114
  }
  return Float32Array.from({ length: columns * rows }, (_, index) => {
    const { x, y } = project(((index % columns) + 0.5) / columns, (Math.floor(index / columns) + 0.5) / rows)
    const left = Math.floor(x - 0.5)
    const top = Math.floor(y - 0.5)
    const fx = x - 0.5 - left
    const fy = y - 0.5 - top
    return (
      (brightness(left, top) * (1 - fx) + brightness(left + 1, top) * fx) * (1 - fy) +
      (brightness(left, top + 1) * (1 - fx) + brightness(left + 1, top + 1) * fx) * fy
    )
  })
}
