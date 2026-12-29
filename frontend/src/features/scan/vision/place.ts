import { CARD_RATIO, type Quad, type Region } from '../../../shared/scan/geometry.ts'
import { ARTWORK } from '../../../shared/scan/hash.ts'

/** Where a card lies: its middle and its width. */
export type Place = { x: number; y: number; width: number }

export function placeOf([a, b, c, d]: Quad): Place {
  return {
    x: (a.x + b.x + c.x + d.x) / 4,
    y: (a.y + b.y + c.y + d.y) / 4,
    width: (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - d.x, c.y - d.y)) / 2,
  }
}

export const placeDistance = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y)

export function isSamePlace(a: Place, b: Place): boolean {
  const width = Math.max(a.width, b.width)
  return placeDistance(a, b) < 0.4 * width && Math.min(a.width, b.width) > 0.7 * width
}

const WHOLE_CARD: Region = { left: 0, top: 0, right: 1, bottom: 1 }

/**
 * Whether cards can be recognised in both places at once. If they overlap, one card lies on the other and must not hide
 * its artwork. Otherwise one of the places only shows a part of a card.
 */
export function canBothBeCards(a: Place, b: Place): boolean {
  const slack = 0.1 * Math.min(a.width, b.width)
  const isHiding = (above: Region, below: Region) => overlap(partOf(a, above), partOf(b, below)) > slack
  if (!isHiding(WHOLE_CARD, WHOLE_CARD)) return true
  if (Math.min(a.width, b.width) < 0.8 * Math.max(a.width, b.width)) return false
  return !isHiding(WHOLE_CARD, ARTWORK) || !isHiding(ARTWORK, WHOLE_CARD)
}

function partOf({ x, y, width }: Place, { left, top, right, bottom }: Region): Region {
  const height = width / CARD_RATIO
  return {
    left: x + (left - 0.5) * width,
    top: y + (top - 0.5) * height,
    right: x + (right - 0.5) * width,
    bottom: y + (bottom - 0.5) * height,
  }
}

/** The shorter side of the common part, negative without one. */
const overlap = (a: Region, b: Region) =>
  Math.min(Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
