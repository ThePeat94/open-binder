import { moveCorners, type Quad } from '../../../shared/scan/geometry.ts'
import { type Brightness, type Hash, hashArtwork } from '../../../shared/scan/hash.ts'
import { findOutlines } from './outline.ts'

const OUTLINES_PER_PLACE = 4
/** Shifts in card widths and zoom: the hash forgives about one percent, the edges are sometimes off by three. */
type Offset = [number, number, number]
const ZOOMED: Offset[] = [
  [0, 0, 1],
  [0, 0, 1.032],
  [0, 0, 0.968],
]
/** Images take turns with them, because more crops at once would take longer. */
const OFFSETS: [Offset[], Offset[]] = [
  [...ZOOMED, [0.02, 0, 1], [-0.02, 0, 1], [0, 0.02, 1], [0, -0.02, 1]],
  [...ZOOMED, [0.022, 0.022, 1], [-0.022, 0.022, 1], [0.022, -0.022, 1], [-0.022, -0.022, 1]],
]

type Crop = { corners: Quad; hash: Hash; score: number }

/** Guesses where the card is in the search image and hashes every guess. The server knows which one is right. */
export function findCrops(image: Brightness, turn = 0): Crop[] {
  const offsets = OFFSETS[turn % 2] as Offset[]
  return findOutlines(image, OUTLINES_PER_PLACE).flatMap(({ corners, score }) => {
    const centerX = corners.reduce((sum, { x }) => sum + x, 0) / 4
    const centerY = corners.reduce((sum, { y }) => sum + y, 0) / 4
    const width = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y)
    return offsets.map(([dx, dy, zoom]) => {
      const moved = moveCorners(corners, ({ x, y }) => ({
        x: centerX + (x - centerX) * zoom + dx * width,
        y: centerY + (y - centerY) * zoom + dy * width,
      }))
      return { corners: moved, hash: hashArtwork(image, moved), score }
    })
  })
}
