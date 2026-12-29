import type { Brightness } from '../../../../shared/scan/hash.ts'

const COLUMNS = 18
const ROWS = 24
/** On a scale from 0 to 255. Camera noise stays below 2 in a cell. */
const CHANGE = 10
/** A share of the image. The smallest cards cover about four times as much. */
const MAX_CHANGED = 0.02

/** Tells for each camera image whether it shows about the same as the one before. */
export function createSteadyCheck(): (image: Brightness) => boolean {
  let previous: Float32Array | null = null
  return (image) => {
    const current = shrink(image)
    const before = previous
    previous = current
    if (!before) return false
    const changed = current.filter((value, cell) => Math.abs(value - (before[cell] as number)) > CHANGE)
    return changed.length <= MAX_CHANGED * current.length
  }
}

function shrink({ values, width, height }: Brightness): Float32Array {
  const sums = new Float32Array(COLUMNS * ROWS)
  const counts = new Float32Array(COLUMNS * ROWS)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = Math.floor((y * ROWS) / height) * COLUMNS + Math.floor((x * COLUMNS) / width)
      sums[cell] = (sums[cell] as number) + (values[y * width + x] as number)
      counts[cell] = (counts[cell] as number) + 1
    }
  }
  return sums.map((sum, cell) => sum / Math.max(1, counts[cell] as number))
}
