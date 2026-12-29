import type { Brightness } from '../../../../shared/scan/hash.ts'

export type EdgeMap = {
  /** Change of brightness from left to right, strong at upright edges. */
  across: Float32Array
  /** Change from top to bottom, strong at level edges. */
  down: Float32Array
  width: number
  height: number
}

/** An edge counts fully when it is `strength` times as strong as the average. */
export function findEdges({ values, width, height }: Brightness, strength: number): EdgeMap {
  const across = new Float32Array(width * height)
  const down = new Float32Array(width * height)
  const at = (index: number) => values[index] as number
  let sumAcross = 0
  let sumDown = 0
  for (let y = 1; y < height - 1; y++) {
    for (let index = y * width + 1; index < (y + 1) * width - 1; index++) {
      const falling = at(index + width + 1) - at(index - width - 1)
      const rising = at(index - width + 1) - at(index + width - 1)
      const horizontal = falling + rising + 2 * (at(index + 1) - at(index - 1))
      const vertical = falling - rising + 2 * (at(index + width) - at(index - width))
      across[index] = horizontal
      down[index] = vertical
      sumAcross += Math.abs(horizontal)
      sumDown += Math.abs(vertical)
    }
  }
  clampTo(across, FAINT + (strength * sumAcross) / values.length)
  clampTo(down, FAINT + (strength * sumDown) / values.length)
  return { across, down, width, height }
}

/** Keeps the noise of an even surface from counting as edges. */
const FAINT = 12

/** Every pixel counts at most 1, so a faint but straight edge beats a few strong spots. */
function clampTo(values: Float32Array, full: number): void {
  for (let index = 0; index < values.length; index++) {
    values[index] = Math.max(-1, Math.min(1, (values[index] as number) / full))
  }
}
