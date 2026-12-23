import {
  CARD_RATIO,
  type Point,
  projectionOnto,
  type Quad,
  quadOf,
  type Region,
} from '../../../../shared/scan/geometry.ts'
import type { Pixels } from '../../../../shared/scan/hash.ts'

/** The search image shows the guide in its middle, with this share of the guide's width around it. */
const SEARCH_MARGIN = 0.14
export const SEARCH_WIDTH = 360
const GUIDE_WIDTH = SEARCH_WIDTH / (1 + 2 * SEARCH_MARGIN)
const GUIDE_HEIGHT = GUIDE_WIDTH / CARD_RATIO
const MARGIN = GUIDE_WIDTH * SEARCH_MARGIN
export const SEARCH_HEIGHT = Math.round(GUIDE_HEIGHT + 2 * MARGIN)

export type Rectangle = { x: number; y: number; width: number; height: number }

/** The part of the photo that has to be scaled to the search image. */
export function searchArea(guide: Rectangle): Rectangle {
  const margin = guide.width * SEARCH_MARGIN
  return {
    x: guide.x - margin,
    y: guide.y - margin,
    width: guide.width + 2 * margin,
    height: guide.height + 2 * margin,
  }
}

/** From the search image back to the photo, to read small print in full resolution. */
export function toPhoto(corners: Quad, area: Rectangle): Quad {
  const scale = area.width / SEARCH_WIDTH
  return corners.map(({ x, y }) => ({ x: area.x + x * scale, y: area.y + y * scale })) as unknown as Quad
}

const LINE_SAMPLES = 40
const COARSE_STEP = 2
const MAX_SLOPE = Math.tan((8 * Math.PI) / 180)
const LINES_PER_SIDE = 8
const MIN_LINE_DISTANCE = 3
const RATIO_TOLERANCE = 0.1
const CHECKED_QUADS = 240
const EDGE_SAMPLES = 14
/** About one percent of the card. */
const LAYOUT_REACH = 3

const WHOLE_CARD: Region = { left: 0, top: 0, right: 1, bottom: 1 }
/** Where frames since 2015 and before begin inside the border: on a dark table the border itself is invisible. */
const INSIDE_BORDER: Region[] = [
  { left: 0.04, top: 0.029, right: 0.96, bottom: 0.925 },
  { left: 0.05, top: 0.036, right: 0.95, bottom: 0.957 },
]
/** What has straight edges inside a card: the illustration on modern and on old frames, or title and type line. */
const LAYOUTS: Region[][] = [
  [{ left: 0.079, top: 0.113, right: 0.921, bottom: 0.553 }],
  [{ left: 0.118, top: 0.093, right: 0.88, bottom: 0.535 }],
  [
    { left: 0.059, top: 0.046, right: 0.941, bottom: 0.102 },
    { left: 0.059, top: 0.565, right: 0.941, bottom: 0.617 },
  ],
]

export type FoundCard = { corners: Quad; score: number }

type Edges = {
  /** Upright and level edges, for finding the outline exactly. */
  sharp: EdgeMap
  /** The same edges, but a few pixels wide: frames differ slightly, so the layout only has to fit roughly. */
  wide: EdgeMap
}
type EdgeMap = { across: Float32Array; down: Float32Array; width: number; height: number }
/** One side of a rectangle, given by its position at both ends of the guide's side. */
type Line = { from: number; to: number; support: number }

/** Finds rectangles that are built like a card near the guide, the most convincing first. */
export function findCards(image: Pixels, limit: number): FoundCard[] {
  const edges = findEdges(image)
  const quads = combine(
    findLines(edges, true, 0),
    findLines(edges, true, GUIDE_WIDTH),
    findLines(edges, false, 0),
    findLines(edges, false, GUIDE_HEIGHT),
  )
  const cards = quads.flatMap((corners) => {
    const inner = INSIDE_BORDER.map((region) => quadOf(projectionOnto(corners), around(region)))
    return [corners, ...inner].map((quad) => ({ corners: quad, score: rate(edges, quad) }))
  })
  cards.sort((a, b) => b.score - a.score)

  const found: FoundCard[] = []
  for (const card of cards) {
    if (found.length === limit) break
    if (found.some((other) => farthestCorner(other.corners, card.corners) < 0.012 * GUIDE_WIDTH)) continue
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

function findEdges({ data, width, height }: Pixels): Edges {
  const light = new Float32Array(width * height)
  for (let index = 0; index < light.length; index++) {
    const at = index * 4
    light[index] = (data[at] ?? 0) * 0.299 + (data[at + 1] ?? 0) * 0.587 + (data[at + 2] ?? 0) * 0.114
  }
  const across = new Float32Array(width * height)
  const down = new Float32Array(width * height)
  const at = (x: number, y: number) => light[y * width + x] as number
  let sumAcross = 0
  let sumDown = 0
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x
      const falling = at(x + 1, y + 1) - at(x - 1, y - 1)
      const rising = at(x + 1, y - 1) - at(x - 1, y + 1)
      const horizontal = falling + rising + 2 * (at(x + 1, y) - at(x - 1, y))
      const vertical = falling - rising + 2 * (at(x, y + 1) - at(x, y - 1))
      across[index] = horizontal
      down[index] = vertical
      sumAcross += Math.abs(horizontal)
      sumDown += Math.abs(vertical)
    }
  }
  clampTo(across, 12 + (1.5 * sumAcross) / light.length)
  clampTo(down, 12 + (1.5 * sumDown) / light.length)
  return {
    sharp: { across, down, width, height },
    wide: { across: widen(across, 1), down: widen(down, width), width, height },
  }
}

/** Gives every pixel the strongest edge within LAYOUT_REACH pixels on both sides. */
function widen(values: Float32Array, step: number): Float32Array {
  let wide = values
  for (let reach = 1; reach <= LAYOUT_REACH; reach *= 2) {
    const next = new Float32Array(wide.length)
    const offset = reach * step
    for (let index = offset; index < wide.length - offset; index++) {
      const before = wide[index - offset] as number
      const after = wide[index + offset] as number
      const stronger = Math.abs(before) > Math.abs(after) ? before : after
      const here = wide[index] as number
      next[index] = Math.abs(here) > Math.abs(stronger) ? here : stronger
    }
    wide = next
  }
  return wide
}

/** Every pixel counts at most 1, so a faint but straight edge beats a few strong spots. */
function clampTo(values: Float32Array, full: number): void {
  for (let index = 0; index < values.length; index++) {
    values[index] = Math.max(-1, Math.min(1, (values[index] as number) / full))
  }
}

/** Edges of a card are bright on the same side all along, edges of patterns change. */
const support = (sum: number, total: number, count: number) => (0.6 * Math.abs(sum) + 0.4 * total) / count

function findLines({ sharp: { across, down, width } }: Edges, upright: boolean, side: number): Line[] {
  const length = upright ? GUIDE_HEIGHT : GUIDE_WIDTH
  const measure = (from: number, to: number) => {
    let sum = 0
    let total = 0
    for (let sample = 0; sample < LINE_SAMPLES; sample++) {
      const share = 0.06 + (0.88 * sample) / (LINE_SAMPLES - 1)
      const along = Math.round(MARGIN + share * length)
      const offset = Math.round(from + (to - from) * share)
      const value = (upright ? across[along * width + offset] : down[offset * width + along]) ?? 0
      sum += value
      total += Math.abs(value)
    }
    return support(sum, total, LINE_SAMPLES)
  }
  const first = side + MARGIN * 0.05
  const last = side + MARGIN * 1.95
  const maxDifference = Math.min(last - first, MAX_SLOPE * length)
  const lines: Line[] = []
  for (let from = first; from <= last; from += COARSE_STEP) {
    for (
      let to = Math.max(first, from - maxDifference);
      to <= Math.min(last, from + maxDifference);
      to += COARSE_STEP
    ) {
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
  const quads: { corners: Quad; score: number }[] = []
  for (const l of left) {
    for (const r of right) {
      for (const t of top) {
        for (const b of bottom) {
          const corners: Quad = [cross(l, t), cross(r, t), cross(r, b), cross(l, b)]
          const width = distance(corners[0], corners[1]) + distance(corners[3], corners[2])
          const height = distance(corners[0], corners[3]) + distance(corners[1], corners[2])
          const deviation = Math.abs(Math.log(width / height / CARD_RATIO)) / RATIO_TOLERANCE
          if (deviation > 1) continue
          quads.push({ corners, score: l.support + r.support + t.support + b.support - deviation * 0.6 })
        }
      }
    }
  }
  quads.sort((a, b) => b.score - a.score)
  return quads.slice(0, CHECKED_QUADS).map(({ corners }) => corners)
}

/** `from` and `to` are measured at the ends of the guide, so upright and level lines meet where both agree. */
function cross(upright: Line, level: Line): Point {
  const slopeX = (upright.to - upright.from) / GUIDE_HEIGHT
  const slopeY = (level.to - level.from) / GUIDE_WIDTH
  const x = (upright.from + slopeX * (level.from - MARGIN - slopeY * MARGIN)) / (1 - slopeX * slopeY)
  return { x, y: level.from + slopeY * (x - MARGIN) }
}

/** Compares the photo with the edges a card has: its outline and those of its layout. */
function rate(edges: Edges, corners: Quad): number {
  const project = projectionOnto(corners)
  const outline = rateRegion(edges.sharp, project, WHOLE_CARD)
  const layouts = LAYOUTS.map(
    (regions) => regions.reduce((sum, region) => sum + rateRegion(edges.wide, project, region), 0) / regions.length,
  )
  return 0.45 * outline + 0.55 * Math.max(...layouts, 0.3)
}

function rateRegion(edges: EdgeMap, project: (u: number, v: number) => Point, region: Region): number {
  const { left, top, right, bottom } = region
  const width = right - left
  const height = bottom - top
  return (
    (rateEdge(edges, true, (t) => project(left, top + t * height)) +
      rateEdge(edges, true, (t) => project(right, top + t * height)) +
      rateEdge(edges, false, (t) => project(left + t * width, top)) +
      rateEdge(edges, false, (t) => project(left + t * width, bottom))) /
    4
  )
}

function rateEdge({ across, down, width, height }: EdgeMap, upright: boolean, position: (t: number) => Point): number {
  const values = upright ? across : down
  let sum = 0
  let total = 0
  for (let sample = 0; sample < EDGE_SAMPLES; sample++) {
    const { x, y } = position(0.08 + (0.84 * sample) / (EDGE_SAMPLES - 1))
    const column = Math.round(x)
    const row = Math.round(y)
    if (column < 0 || row < 0 || column >= width || row >= height) continue
    const value = values[row * width + column] as number
    sum += value
    total += Math.abs(value)
  }
  return support(sum, total, EDGE_SAMPLES)
}

/** Moves sides and corners as long as the card fits better. */
function improve(edges: Edges, card: FoundCard): FoundCard {
  let best = card
  for (const step of [3, 1.5, 0.75]) {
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

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const farthestCorner = (a: Quad, b: Quad) => Math.max(...a.map((point, index) => distance(point, b[index] as Point)))
