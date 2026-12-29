import { perspective, projectionOnto, type Quad, quadOf, type Region, rectangle } from './geometry.ts'

export type Pixels = { data: Uint8Array | Uint8ClampedArray; width: number; height: number }
/** One value from 0 to 255 per pixel. Colors do not matter for finding and recognising a card. */
export type Brightness = { values: Float32Array; width: number; height: number }

/** Inside the illustration on every regular frame since 1993, away from title, frame and text box. */
export const ARTWORK: Region = { left: 0.13, top: 0.13, right: 0.87, bottom: 0.52 }
const GRID = 32
const SAMPLES = 3
export const HASH_BITS = 256
export const HASH_WORDS = HASH_BITS / 32

export type Hash = Uint32Array

const FREQUENCIES = lowestFrequencies(HASH_BITS)
const MAX_FREQUENCY = Math.max(...FREQUENCIES.flat())
const COSINES = Array.from({ length: MAX_FREQUENCY + 1 }, (_, frequency) =>
  Float32Array.from({ length: GRID }, (_, index) => Math.cos((Math.PI * frequency * (index + 0.5)) / GRID)),
)

/** Low frequencies first: they survive blur and small shifts best. The brightness (0, 0) is left out. */
function lowestFrequencies(count: number): [number, number][] {
  const all = Array.from({ length: GRID * GRID }, (_, index): [number, number] => [
    index % GRID,
    Math.floor(index / GRID),
  ])
  return all.sort(([ax, ay], [bx, by]) => ax * ax + ay * ay - bx * bx - by * by || ax - bx).slice(1, count + 1)
}

export function brightnessOf({ data, width, height }: Pixels): Brightness {
  const values = new Float32Array(width * height)
  for (let index = 0; index < values.length; index++) {
    const at = index * 4
    values[index] = (data[at] ?? 0) * 0.299 + (data[at + 1] ?? 0) * 0.587 + (data[at + 2] ?? 0) * 0.114
  }
  return { values, width, height }
}

export function hashArtwork(image: Brightness, card: Quad = rectangle(0, 0, image.width, image.height)): Hash {
  const grid = sampleGrid(image, quadOf(projectionOnto(card), ARTWORK))
  const rows = COSINES.map((cosine) => {
    const row = new Float32Array(GRID)
    for (let y = 0; y < GRID; y++) {
      let sum = 0
      for (let x = 0; x < GRID; x++) sum += (grid[y * GRID + x] as number) * (cosine[x] as number)
      row[y] = sum
    }
    return row
  })
  const hash = new Uint32Array(HASH_WORDS)
  FREQUENCIES.forEach(([fx, fy], bit) => {
    const row = rows[fx] as Float32Array
    const cosine = COSINES[fy] as Float32Array
    let sum = 0
    for (let y = 0; y < GRID; y++) sum += (row[y] as number) * (cosine[y] as number)
    if (sum > 0) hash[bit >>> 5] = (hash[bit >>> 5] as number) | (1 << (bit & 31))
  })
  return hash
}

function sampleGrid({ values, width, height }: Brightness, area: Quad): Float32Array {
  const [a, b, c, d, e, f, g, h] = perspective(area)
  const grid = new Float32Array(GRID * GRID)
  const step = 1 / (GRID * SAMPLES)
  for (let line = 0; line < GRID * SAMPLES; line++) {
    const row = Math.floor(line / SAMPLES) * GRID
    const u = step / 2
    const v = (line + 0.5) * step
    let x = a * u + b * v + c
    let y = d * u + e * v + f
    let w = g * u + h * v + 1
    for (let column = 0; column < GRID; column++) {
      let sum = 0
      for (let sample = 0; sample < SAMPLES; sample++) {
        const px = Math.min(width - 1, Math.max(0, Math.floor(x / w)))
        const py = Math.min(height - 1, Math.max(0, Math.floor(y / w)))
        sum += values[py * width + px] as number
        x += a * step
        y += d * step
        w += g * step
      }
      grid[row + column] = (grid[row + column] as number) + sum
    }
  }
  return grid
}

/** 0 is the same picture, unrelated pictures are around 128. */
export function differentBits(a: Hash, b: Hash): number {
  return a.reduce((sum, word, index) => sum + countBits(word ^ (b[index] as number)), 0)
}

export function countBits(value: number): number {
  let bits = value - ((value >>> 1) & 0x55555555)
  bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333)
  return Math.imul((bits + (bits >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24
}

export function formatHash(hash: Hash): string {
  return Array.from(hash, (word) => word.toString(16).padStart(8, '0')).join('')
}

export function parseHash(text: string): Hash {
  return Uint32Array.from({ length: HASH_WORDS }, (_, index) =>
    Number.parseInt(text.slice(index * 8, index * 8 + 8), 16),
  )
}
