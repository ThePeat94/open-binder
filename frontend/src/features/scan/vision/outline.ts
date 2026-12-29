import {
  CARD_RATIO,
  type Matrix,
  type Point,
  perspective,
  projectionOnto,
  type Quad,
  quadOf,
  type Rectangle,
  type Region,
} from '../../../shared/scan/geometry.ts'
import type { Brightness } from '../../../shared/scan/hash.ts'
import { type EdgeMap, findEdges } from './edges.ts'

/** The search image shows the place in its middle, with this share of the place's width around it. */
const SEARCH_MARGIN = 0.13
export const SEARCH_WIDTH = 300
const PLACE_WIDTH = SEARCH_WIDTH / (1 + 2 * SEARCH_MARGIN)
const PLACE_HEIGHT = PLACE_WIDTH / CARD_RATIO
const MARGIN = PLACE_WIDTH * SEARCH_MARGIN
export const SEARCH_HEIGHT = Math.round(PLACE_HEIGHT + 2 * MARGIN)

/** The part of the photo that has to be scaled to the search image. */
export function searchArea(place: Rectangle): Rectangle {
  const margin = place.width * SEARCH_MARGIN
  return {
    x: place.x - margin,
    y: place.y - margin,
    width: place.width + 2 * margin,
    height: place.height + 2 * margin,
  }
}

/** From the search image back to the photo, to read small print in full resolution. */
export function toPhoto(corners: Quad, area: Rectangle): Quad {
  const scale = area.width / SEARCH_WIDTH
  return corners.map(({ x, y }) => ({ x: area.x + x * scale, y: area.y + y * scale })) as unknown as Quad
}

export function toSearchImage(corners: Quad, area: Rectangle): Quad {
  const scale = SEARCH_WIDTH / area.width
  return corners.map(({ x, y }) => ({ x: (x - area.x) * scale, y: (y - area.y) * scale })) as unknown as Quad
}

const LINE_SAMPLES = 40
const LINE_STEP = 1.7
const MAX_SLOPE = Math.tan((8 * Math.PI) / 180)
const LINES_PER_SIDE = 6
const MIN_LINE_DISTANCE = 2.5
const RATIO_TOLERANCE = 0.1
const CHECKED_QUADS = 160
const EDGE_SAMPLES = 14
/** Two guesses differ by at least this share of the card's width. */
const MIN_DIFFERENCE = 0.02
const EDGE_STRENGTH = 1.5
/** So many pixels become one for comparing the layout. */
const CELL = 2

const WHOLE_CARD: Region = { left: 0, top: 0, right: 1, bottom: 1 }
/** Where frames since 2015 and before begin inside the border: on a dark table the border itself is invisible. */
const INSIDE_BORDER: Region[] = [
  { left: 0.04, top: 0.029, right: 0.96, bottom: 0.925 },
  { left: 0.05, top: 0.036, right: 0.95, bottom: 0.957 },
]

type Side = { isUpright: boolean; from: Point; to: Point }
const sidesOf = ({ left, top, right, bottom }: Region): Side[] => [
  { isUpright: true, from: { x: left, y: top }, to: { x: left, y: bottom } },
  { isUpright: true, from: { x: right, y: top }, to: { x: right, y: bottom } },
  { isUpright: false, from: { x: left, y: top }, to: { x: right, y: top } },
  { isUpright: false, from: { x: left, y: bottom }, to: { x: right, y: bottom } },
]
const CARD_SIDES = sidesOf(WHOLE_CARD)
/** What has straight edges inside a card: the illustration on modern and on old frames, or title and type line. */
const LAYOUTS = [
  sidesOf({ left: 0.079, top: 0.113, right: 0.921, bottom: 0.553 }),
  sidesOf({ left: 0.118, top: 0.093, right: 0.88, bottom: 0.535 }),
  [
    ...sidesOf({ left: 0.059, top: 0.046, right: 0.941, bottom: 0.102 }),
    ...sidesOf({ left: 0.059, top: 0.565, right: 0.941, bottom: 0.617 }),
  ],
]

type Outline = { corners: Quad; score: number }

type Edges = {
  /** For finding the outline exactly. */
  sharp: EdgeMap
  /** The strongest edge near every pixel: frames differ slightly, so the layout only has to fit roughly. */
  wide: EdgeMap
}
/** One side of a rectangle, given by its position at both ends of the place's side. */
type Line = { from: number; to: number; support: number }

/** Finds rectangles that are built like a card near the place, the most convincing first. */
export function findOutlines(image: Brightness, limit: number): Outline[] {
  const sharp = findEdges(image, EDGE_STRENGTH)
  const edges = { sharp, wide: widen(sharp) }
  const quads = combine(
    findLines(sharp, true, 0),
    findLines(sharp, true, PLACE_WIDTH),
    findLines(sharp, false, 0),
    findLines(sharp, false, PLACE_HEIGHT),
  )
  const cards = quads.flatMap((corners) => {
    const inner = INSIDE_BORDER.map((region) => quadOf(projectionOnto(corners), around(region)))
    return [corners, ...inner].map((quad) => ({ corners: quad, score: rate(edges, quad) }))
  })
  cards.sort((a, b) => b.score - a.score)

  const found: Outline[] = []
  for (const card of cards) {
    if (found.length === limit) break
    if (found.some((other) => farthestCorner(other.corners, card.corners) < MIN_DIFFERENCE * PLACE_WIDTH)) continue
    found.push(improve(edges, card))
  }
  return found.sort((a, b) => b.score - a.score)
}

/** The whole card, seen from a part of it: the part becomes the unit square. */
function around({ left, top, right, bottom }: Region): Region {
  return {
    left: -left / (right - left),
    top: -top / (bottom - top),
    right: (1 - left) / (right - left),
    bottom: (1 - top) / (bottom - top),
  }
}

function widen({ across, down, width, height }: EdgeMap): EdgeMap {
  const columns = Math.ceil(width / CELL)
  const rows = Math.ceil(height / CELL)
  const strongest = (values: Float32Array, step: number) => {
    const cells = new Float32Array(columns * rows)
    for (let y = 0; y < height; y++) {
      const row = Math.floor(y / CELL) * columns
      for (let x = 0; x < width; x++) {
        const cell = row + Math.floor(x / CELL)
        cells[cell] = Math.max(cells[cell] as number, Math.abs(values[y * width + x] as number))
      }
    }
    const wide = new Float32Array(cells.length)
    for (let cell = step; cell < cells.length - step; cell++) {
      wide[cell] = Math.max(cells[cell - step] as number, cells[cell] as number, cells[cell + step] as number)
    }
    return wide
  }
  return { across: strongest(across, 1), down: strongest(down, columns), width: columns, height: rows }
}

/** Edges of a card are bright on the same side all along, edges of patterns change. */
const support = (sum: number, total: number, count: number) => (0.3 * Math.abs(sum) + 0.7 * total) / count

function findLines({ across, down, width }: EdgeMap, isUpright: boolean, side: number): Line[] {
  const length = isUpright ? PLACE_HEIGHT : PLACE_WIDTH
  const shares = Float32Array.from({ length: LINE_SAMPLES }, (_, sample) => 0.06 + (0.88 * sample) / (LINE_SAMPLES - 1))
  const alongs = shares.map((share) => Math.round(MARGIN + share * length))
  const measure = (from: number, to: number) => {
    let sum = 0
    let total = 0
    for (let sample = 0; sample < LINE_SAMPLES; sample++) {
      const along = alongs[sample] as number
      const offset = Math.round(from + (to - from) * (shares[sample] as number))
      const value = (isUpright ? across[along * width + offset] : down[offset * width + along]) as number
      sum += value
      total += Math.abs(value)
    }
    return support(sum, total, LINE_SAMPLES)
  }
  const first = side + MARGIN * 0.05
  const last = side + MARGIN * 1.95
  const maxDifference = Math.min(last - first, MAX_SLOPE * length)
  const lines: Line[] = []
  for (let from = first; from <= last; from += LINE_STEP) {
    for (let to = Math.max(first, from - maxDifference); to <= Math.min(last, from + maxDifference); to += LINE_STEP) {
      lines.push({ from, to, support: measure(from, to) })
    }
  }
  lines.sort((a, b) => b.support - a.support)

  const best: Line[] = []
  for (const line of lines) {
    if (best.length === LINES_PER_SIDE) break
    const isNew = best.every(
      (other) => Math.abs(other.from - line.from) + Math.abs(other.to - line.to) >= 2 * MIN_LINE_DISTANCE,
    )
    if (isNew) best.push(line)
  }
  return best
}

function combine(left: Line[], right: Line[], top: Line[], bottom: Line[]): Quad[] {
  const quads: { sides: [Line, Line, Line, Line]; score: number }[] = []
  for (const l of left) {
    for (const r of right) {
      const width = r.from + r.to - l.from - l.to
      for (const t of top) {
        for (const b of bottom) {
          const height = b.from + b.to - t.from - t.to
          const deviation = Math.abs(Math.log(width / height / CARD_RATIO)) / RATIO_TOLERANCE
          if (deviation > 1) continue
          const score = l.support + r.support + t.support + b.support - deviation * 0.6
          quads.push({ sides: [l, r, t, b], score })
        }
      }
    }
  }
  quads.sort((a, b) => b.score - a.score)
  return quads
    .slice(0, CHECKED_QUADS)
    .map(({ sides: [l, r, t, b] }) => [cross(l, t), cross(r, t), cross(r, b), cross(l, b)])
}

/** `from` and `to` are measured at the ends of the place, so upright and level lines meet where both agree. */
function cross(upright: Line, level: Line): Point {
  const slopeX = (upright.to - upright.from) / PLACE_HEIGHT
  const slopeY = (level.to - level.from) / PLACE_WIDTH
  const x = (upright.from + slopeX * (level.from - MARGIN - slopeY * MARGIN)) / (1 - slopeX * slopeY)
  return { x, y: level.from + slopeY * (x - MARGIN) }
}

/** Compares the photo with the edges a card has: its outline and those of its layout. */
function rate(edges: Edges, corners: Quad): number {
  const card = perspective(corners)
  const layouts = LAYOUTS.map((sides) => rateSides(edges.wide, card, sides, CELL))
  return 0.2 * rateSides(edges.sharp, card, CARD_SIDES, 1) + 0.8 * Math.max(...layouts)
}

/** `scale` is the size of a pixel of the edge map. */
function rateSides({ across, down, width, height }: EdgeMap, card: Matrix, sides: Side[], scale: number): number {
  const [a, b, c, d, e, f, g, h] = card
  let result = 0
  for (const { isUpright, from, to } of sides) {
    const values = isUpright ? across : down
    const du = (0.84 * (to.x - from.x)) / (EDGE_SAMPLES - 1)
    const dv = (0.84 * (to.y - from.y)) / (EDGE_SAMPLES - 1)
    const u = from.x + 0.08 * (to.x - from.x)
    const v = from.y + 0.08 * (to.y - from.y)
    let x = a * u + b * v + c
    let y = d * u + e * v + f
    let w = (g * u + h * v + 1) * scale
    let sum = 0
    let total = 0
    for (let sample = 0; sample < EDGE_SAMPLES; sample++) {
      const column = Math.round(x / w)
      const row = Math.round(y / w)
      if (column >= 0 && row >= 0 && column < width && row < height) {
        const value = values[row * width + column] as number
        sum += value
        total += Math.abs(value)
      }
      x += a * du + b * dv
      y += d * du + e * dv
      w += (g * du + h * dv) * scale
    }
    result += support(sum, total, EDGE_SAMPLES)
  }
  return result / sides.length
}

/** Moves sides and corners as long as the card fits better. */
function improve(edges: Edges, card: Outline): Outline {
  let best = card
  for (const step of [2.5, 1.25, 0.6]) {
    for (let round = 0; round < 4; round++) {
      const before = best.score
      for (const moved of MOVES) {
        for (const [dx, dy] of [
          [step, 0],
          [-step, 0],
          [0, step],
          [0, -step],
        ] as const) {
          const corners = best.corners.map((point, index) =>
            moved.includes(index) ? { x: point.x + dx, y: point.y + dy } : point,
          ) as unknown as Quad
          const score = rate(edges, corners)
          if (score > best.score) best = { corners, score }
        }
      }
      if (best.score === before) break
    }
  }
  return best
}

const MOVES = [[0, 1, 2, 3], [0, 1], [1, 2], [2, 3], [3, 0], [0], [1], [2], [3]]

const cornerDistance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const farthestCorner = (a: Quad, b: Quad) =>
  Math.max(...a.map((point, index) => cornerDistance(point, b[index] as Point)))
