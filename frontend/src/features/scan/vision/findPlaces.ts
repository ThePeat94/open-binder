import { CARD_RATIO, type Rectangle, type Region } from '../../../shared/scan/geometry.ts'
import type { Brightness } from '../../../shared/scan/hash.ts'
import { type EdgeMap, findEdges } from './edges.ts'
import { isSamePlace, type Place } from './place.ts'

/** The image should be scaled so that the largest card in the view is this wide. */
export const LARGEST_CARD = 140
/** Card widths to look for, as a share of the largest one. For the upper half, half the resolution is enough. */
const [SMALLEST, MIDDLE, LARGEST] = [0.33, 0.6, 1.05]
const ANGLES = [-7, -3.5, 0, 3.5, 7]
/** Of about 1.4. Cards reach 0.9 or more, most other things stay below. */
const MIN_SCORE = 0.8
/** The larger a card is, the less likely its edges are there by chance. */
const LARGE_BONUS = 0.08
const ROUGH_EDGE_STRENGTH = 3.5
/** Cards may stick out of the image by a few pixels. */
const PADDING = 6
/** Only the best place counts in every square of so many pixels. */
const ROUGH_CELL = 14

type Rated = Place & { score: number }

type Side = { part: number; isUpright: boolean; at: number; from: number; to: number }
const sidesOf = (part: number, { left, top, right, bottom }: Region): Side[] => [
  { part, isUpright: true, at: left, from: top, to: bottom },
  { part, isUpright: true, at: right, from: top, to: bottom },
  { part, isUpright: false, at: top, from: left, to: right },
  { part, isUpright: false, at: bottom, from: left, to: right },
]
/** The card, the frame inside its border and the illustration. Cards without a frame have a title and a type line. */
const SIDES = [
  ...sidesOf(0, { left: 0, top: 0, right: 1, bottom: 1 }),
  ...sidesOf(1, { left: 0.045, top: 0.033, right: 0.955, bottom: 0.94 }),
  ...sidesOf(2, { left: 0.095, top: 0.105, right: 0.905, bottom: 0.545 }),
  ...[0.046, 0.102, 0.565, 0.617].map((at) => ({ part: 3, isUpright: false, at, from: 0.059, to: 0.941 })),
]

/**
 * Finds roughly where cards lie, the most likely places first. The middle of a card has to be in the `view`. All edges
 * are added up along lines beforehand, so that trying a position, size and angle costs only a few subtractions.
 */
export function findPlaces(image: Brightness, view: Rectangle): Place[] {
  const largest = Math.min(view.width, view.height * CARD_RATIO)
  const halfView = { x: view.x / 2, y: view.y / 2, width: view.width / 2, height: view.height / 2 }
  const small = tryPlaces(image, view, [largest * SMALLEST, largest * MIDDLE], 1.13, 3)
  const large = tryPlaces(halve(image), halfView, [(largest * MIDDLE) / 2, (largest * LARGEST) / 2], 1.12, 2)
  const found = [
    ...small,
    ...large.map(({ x, y, width, score }) => ({ x: 2 * x, y: 2 * y, width: 2 * width, score: score + LARGE_BONUS })),
  ]
  const places: Place[] = []
  for (const { score, ...place } of found.sort((a, b) => b.score - a.score)) {
    if (score >= MIN_SCORE && !places.some((other) => isSamePlace(place, other))) places.push(place)
  }
  return places
}

function tryPlaces(
  image: Brightness,
  view: Rectangle,
  [from, to]: [number, number],
  sizeStep: number,
  step: number,
): Rated[] {
  const edges = widenAndPad(findEdges(image, ROUGH_EDGE_STRENGTH))
  const columns = edges.width
  const cells: Rated[] = []
  const scores = Array.from({ length: 4 }, () => new Float32Array(columns))
  const [outline, border, art, bars] = scores as [Float32Array, Float32Array, Float32Array, Float32Array]
  const sizes = Math.round(Math.log(to / from) / Math.log(sizeStep))

  for (const angle of ANGLES) {
    const cos = Math.cos((angle * Math.PI) / 180)
    const sin = Math.sin((angle * Math.PI) / 180)
    const { upright, level, drift } = addUp(edges, sin / cos)
    for (let size = 0; size < sizes; size++) {
      const width = from * (to / from) ** ((size + 0.5) / sizes)
      const height = width / CARD_RATIO
      const reachX = (width * cos + height * Math.abs(sin)) / 2 - Math.min(PADDING - 2, 0.05 * width)
      const reachY = (height * cos + width * Math.abs(sin)) / 2 - Math.min(PADDING - 2, 0.05 * width)
      const left = Math.ceil(PADDING + Math.max(view.x, reachX))
      const right = Math.floor(PADDING + Math.min(view.x + view.width, image.width - reachX))
      const top = Math.ceil(PADDING + Math.max(view.y, reachY))
      const bottom = Math.floor(PADDING + Math.min(view.y + view.height, image.height - reachY))

      const lines = SIDES.map(({ part, ...side }) => ({
        sums: scores[part] as Float32Array,
        ...lineOf(side, width, angle),
      }))
      for (let y = top; y <= bottom; y += step) {
        for (const sums of scores) sums.fill(0)
        for (const { sums, isUpright, first, last, weight } of lines) {
          const end = (y + last.y) * columns + last.x
          if (isUpright) {
            const row = y + first.y - 1
            const start = row * columns + last.x + (drift[y + last.y] as number) - (drift[row] as number)
            for (let x = left; x <= right; x += step) {
              sums[x] = (sums[x] as number) + ((upright[end + x] as number) - (upright[start + x] as number)) * weight
            }
          } else {
            for (let x = left; x <= right; x += step) {
              const column = x + first.x - 1
              const row = y + last.y - (drift[x + last.x] as number) + (drift[column] as number)
              const sum = (level[end + x] as number) - (level[row * columns + column] as number)
              sums[x] = (sums[x] as number) + sum * weight
            }
          }
        }
        const cellRow = Math.floor(y / ROUGH_CELL) * Math.ceil(columns / ROUGH_CELL)
        for (let x = left; x <= right; x += step) {
          const score =
            0.65 * withHalf(outline[x] as number, border[x] as number, 0.5) +
            0.35 * withHalf(art[x] as number, bars[x] as number, 0.15)
          const cell = cellRow + Math.floor(x / ROUGH_CELL)
          if (score > (cells[cell]?.score ?? 0)) cells[cell] = { x: x - PADDING, y: y - PADDING, width, score }
        }
      }
    }
  }
  return cells.filter(Boolean)
}

/** From its first to its last pixel, seen from the middle of the card. */
function lineOf({ isUpright, at, from, to }: Omit<Side, 'part'>, width: number, angle: number) {
  const cos = Math.cos((angle * Math.PI) / 180)
  const sin = Math.sin((angle * Math.PI) / 180)
  const end = (share: number) => {
    const x = ((isUpright ? at : share) - 0.5) * width
    const y = (((isUpright ? share : at) - 0.5) * width) / CARD_RATIO
    return { x: Math.round(x * cos - y * sin), y: Math.round(x * sin + y * cos) }
  }
  const [first, last] = [end(from), end(to)]
  const length = isUpright ? last.y - first.y + 1 : last.x - first.x + 1
  return { isUpright, first, last, weight: 1 / length / 4 }
}

/** The better one counts, and the other one a little. */
const withHalf = (a: number, b: number, share: number) => Math.max(a, b) + share * Math.min(a, b)

/** Sums of all edges along lines that are tilted by `slope`, from the edge of the image up to every pixel. */
function addUp({ across, down, width, height }: EdgeMap, slope: number) {
  const drift = Int32Array.from({ length: Math.max(width, height) }, (_, index) => Math.round(index * slope))
  const turn = (index: number) => (drift[index] as number) - (drift[index - 1] as number)
  const upright = across.slice()
  const level = down.slice()
  for (let y = 1; y < height; y++) {
    const before = turn(y) - width
    for (let index = y * width + 1; index < (y + 1) * width - 1; index++) {
      upright[index] = (upright[index] as number) + (upright[index + before] as number)
    }
  }
  for (let x = 1; x < width; x++) {
    const before = -turn(x) * width - 1
    for (let index = width + x; index < (height - 1) * width; index += width) {
      level[index] = (level[index] as number) + (level[index + before] as number)
    }
  }
  return { upright, level, drift }
}

/** Strength of the edges only, three pixels wide because a card never fits exactly, with PADDING on all sides. */
function widenAndPad({ across, down, width, height }: EdgeMap): EdgeMap {
  const wide = {
    across: new Float32Array((width + 2 * PADDING) * (height + 2 * PADDING)),
    down: new Float32Array((width + 2 * PADDING) * (height + 2 * PADDING)),
    width: width + 2 * PADDING,
    height: height + 2 * PADDING,
  }
  const strongest = (values: Float32Array, index: number, step: number) =>
    Math.max(
      Math.abs(values[index - step] as number),
      Math.abs(values[index] as number),
      Math.abs(values[index + step] as number),
    )
  for (let y = 1; y < height - 1; y++) {
    const shift = (y + PADDING) * wide.width + PADDING - y * width
    for (let index = y * width + 1; index < (y + 1) * width - 1; index++) {
      wide.across[index + shift] = strongest(across, index, 1)
      wide.down[index + shift] = strongest(down, index, width)
    }
  }
  return wide
}

function halve({ values, width, height }: Brightness): Brightness {
  const half = { values: new Float32Array((width >> 1) * (height >> 1)), width: width >> 1, height: height >> 1 }
  for (let index = 0; index < half.values.length; index++) {
    const at = 2 * (Math.floor(index / half.width) * width + (index % half.width))
    const upper = (values[at] as number) + (values[at + 1] as number)
    const lower = (values[at + width] as number) + (values[at + width + 1] as number)
    half.values[index] = (upper + lower) / 4
  }
  return half
}
