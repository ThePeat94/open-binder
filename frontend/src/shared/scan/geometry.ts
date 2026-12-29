export type Point = { x: number; y: number }
/** Corners in reading order: top left, top right, bottom right, bottom left. */
export type Quad = readonly [Point, Point, Point, Point]
/** Parts of the card, from 0 to 1 in both directions. */
export type Region = { left: number; top: number; right: number; bottom: number }

export type Rectangle = { x: number; y: number; width: number; height: number }

/** Width of a Magic card divided by its height. */
export const CARD_RATIO = 63 / 88

type Projection = (u: number, v: number) => Point
/** Position (u, v) on the card is at ((a u + b v + c) / w, (d u + e v + f) / w) in the photo, with w = g u + h v + 1. */
export type Matrix = readonly [number, number, number, number, number, number, number, number, number]

/** Maps positions on the flat card (0 to 1) to positions in the photo, including perspective. */
export function projectionOnto(card: Quad): Projection {
  return apply(perspective(card))
}

/** Maps positions in the photo back to positions on the card. */
export function projectionFrom(card: Quad): Projection {
  const [a, b, c, d, e, f, g, h, i] = perspective(card)
  return apply([
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ])
}

const apply = ([a, b, c, d, e, f, g, h, i]: Matrix): Projection => {
  return (u, v) => {
    const w = g * u + h * v + i
    return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w }
  }
}

export function perspective([a, b, c, d]: Quad): Matrix {
  const dx1 = b.x - c.x
  const dx2 = d.x - c.x
  const dy1 = b.y - c.y
  const dy2 = d.y - c.y
  const sx = a.x - b.x + c.x - d.x
  const sy = a.y - b.y + c.y - d.y
  const determinant = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / determinant
  const h = (dx1 * sy - sx * dy1) / determinant
  return [b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y, g, h, 1]
}

/** The corners of a part of the card, also when the part reaches beyond the card. */
export function quadOf(projection: Projection, { left, top, right, bottom }: Region): Quad {
  return [projection(left, top), projection(right, top), projection(right, bottom), projection(left, bottom)]
}

export function moveCorners([a, b, c, d]: Quad, move: (corner: Point, index: number) => Point): Quad {
  return [move(a, 0), move(b, 1), move(c, 2), move(d, 3)]
}

/** Whether the point lies in the card, whichever way round its corners go. */
export function contains(card: Quad, { x, y }: Point): boolean {
  const sides = card.map((corner, index) => {
    const next = card[(index + 1) % 4] as Point
    return (next.x - corner.x) * (y - corner.y) - (next.y - corner.y) * (x - corner.x)
  })
  return sides.every((side) => side >= 0) || sides.every((side) => side <= 0)
}

export function rectangle(left: number, top: number, width: number, height: number): Quad {
  return [
    { x: left, y: top },
    { x: left + width, y: top },
    { x: left + width, y: top + height },
    { x: left, y: top + height },
  ]
}
