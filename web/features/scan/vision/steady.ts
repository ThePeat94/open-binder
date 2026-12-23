import type { Pixels } from '../../../../shared/scan/hash.ts'

const COLUMNS = 18
const ROWS = 24
/** Average change of brightness from 0 to 255. Camera noise stays below 2, a moving card is above 6. */
const MAX_CHANGE = 4

/** Tells for each camera image whether it shows about the same as the one before. */
export function createSteadyCheck(): (image: Pixels) => boolean {
  let previous: Float32Array | null = null
  return (image) => {
    const current = shrink(image)
    const before = previous
    previous = current
    if (!before) return false
    const change = current.reduce((sum, value, index) => sum + Math.abs(value - (before[index] as number)), 0)
    return change / current.length <= MAX_CHANGE
  }
}

function shrink({ data, width, height }: Pixels): Float32Array {
  const sums = new Float32Array(COLUMNS * ROWS)
  const counts = new Float32Array(COLUMNS * ROWS)
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x += 3) {
      const cell = Math.floor((y * ROWS) / height) * COLUMNS + Math.floor((x * COLUMNS) / width)
      sums[cell] = (sums[cell] as number) + (data[(y * width + x) * 4 + 1] ?? 0)
      counts[cell] = (counts[cell] as number) + 1
    }
  }
  return sums.map((sum, cell) => sum / Math.max(1, counts[cell] as number))
}
