import { createRandom, type Random } from './random.ts'

export type Raster = { width: number; height: number; rgb: Float32Array }
type Color = [number, number, number]

/** A made-up illustration: natural-looking noise, a composition many artworks share, and random shapes. */
export function paintArtwork(seed: number, width: number, height: number): Raster {
  const random = createRandom(seed)
  const rgb = new Float32Array(width * height * 3)
  const dark = color(random, 10, 90)
  const light = color(random, 90, 235)
  const composition = random.pick(['landscape', 'portrait', 'portrait', 'scene', 'scene', 'pattern'] as const)
  const horizon = random.between(0.35, 0.65)
  const focusX = random.normal() * 0.09 + 0.5
  const focusY = random.normal() * 0.08 + 0.48
  const focusSize = random.between(0.3, 0.6)
  const strength = random.between(0.45, 0.9)
  const noise = createNoise(random, random.between(0.45, 0.68))
  const tint = createNoise(random, 0.4)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width
      const v = (y + 0.5) / height
      let mix = 0.5
      if (composition === 'landscape') mix = v < horizon ? 0.85 - 0.25 * (v / horizon) : 0.35 - 0.2 * (v - horizon)
      if (composition === 'portrait') {
        const distance = Math.hypot((u - focusX) * 1.3, v - focusY) / focusSize
        mix = Math.max(0.05, 0.9 - distance * 0.75)
      }
      const value = clamp01(mix * strength + (1 - strength) * 0.5 + noise(u, v) * 0.75)
      const shift = tint(u, v) * 60
      const offset = (y * width + x) * 3
      rgb[offset] = dark[0] + (light[0] - dark[0]) * value + shift
      rgb[offset + 1] = dark[1] + (light[1] - dark[1]) * value
      rgb[offset + 2] = dark[2] + (light[2] - dark[2]) * value - shift
    }
  }

  const shapes = composition === 'pattern' ? random.integer(2, 8) : random.integer(10, 28)
  if (composition === 'portrait') {
    const skin = color(random, 60, 230)
    ellipse(rgb, width, height, { x: focusX, y: focusY - 0.12, rx: 0.1, ry: 0.15, angle: 0, color: skin, alpha: 0.85 })
    const cloth = color(random, 10, 200)
    ellipse(rgb, width, height, { x: focusX, y: focusY + 0.4, rx: 0.24, ry: 0.4, angle: 0, color: cloth, alpha: 0.85 })
  }
  for (let index = 0; index < shapes; index++) {
    const size = 0.02 + 0.28 * random.next() ** 2.5
    ellipse(rgb, width, height, {
      x: random.next(),
      y: random.next(),
      rx: size,
      ry: size * random.between(0.12, 1),
      angle: random.between(0, Math.PI),
      color: color(random, 0, 255),
      alpha: random.between(0.35, 1),
    })
  }
  return { width, height, rgb }
}

type Ellipse = { x: number; y: number; rx: number; ry: number; angle: number; color: Color; alpha: number }

function ellipse(rgb: Float32Array, width: number, height: number, shape: Ellipse): void {
  const reach = Math.max(shape.rx, shape.ry)
  const aspect = width / height
  const cos = Math.cos(shape.angle)
  const sin = Math.sin(shape.angle)
  const edge = 0.004 * height
  const fromY = Math.max(0, Math.floor((shape.y - reach) * height))
  const toY = Math.min(height, Math.ceil((shape.y + reach) * height))
  const fromX = Math.max(0, Math.floor((shape.x - reach / aspect) * width))
  const toX = Math.min(width, Math.ceil((shape.x + reach / aspect) * width))
  for (let y = fromY; y < toY; y++) {
    for (let x = fromX; x < toX; x++) {
      const dx = ((x + 0.5) / width - shape.x) * aspect
      const dy = (y + 0.5) / height - shape.y
      const distance = Math.hypot((dx * cos + dy * sin) / shape.rx, (dy * cos - dx * sin) / shape.ry)
      const cover = clamp01(((1 - distance) * shape.ry * height) / Math.max(1, edge)) * shape.alpha
      if (cover <= 0) continue
      const offset = (y * width + x) * 3
      for (let channel = 0; channel < 3; channel++) {
        const before = rgb[offset + channel] as number
        rgb[offset + channel] = before + ((shape.color[channel] as number) - before) * cover
      }
    }
  }
}

/** Value noise with octaves that get weaker, like the detail in a photo or painting. */
export function createNoise(random: Random, persistence: number, octaves = 6): (u: number, v: number) => number {
  const layers = Array.from({ length: octaves }, (_, octave) => {
    const cells = 2 ** (octave + 1)
    const size = cells + 2
    return {
      cells,
      size,
      amplitude: persistence ** octave,
      values: Float32Array.from({ length: size * size }, () => random.next() * 2 - 1),
    }
  })
  const total = layers.reduce((sum, layer) => sum + layer.amplitude, 0)
  return (u, v) => {
    let sum = 0
    for (const { cells, size, amplitude, values } of layers) {
      const x = u * cells
      const y = v * cells
      const column = Math.floor(x)
      const row = Math.floor(y)
      const fx = smooth(x - column)
      const fy = smooth(y - row)
      const offset = row * size + column
      const top = (values[offset] as number) * (1 - fx) + (values[offset + 1] as number) * fx
      const bottom = (values[offset + size] as number) * (1 - fx) + (values[offset + size + 1] as number) * fx
      sum += (top * (1 - fy) + bottom * fy) * amplitude
    }
    return (sum / total) * 1.6
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const color = (random: Random, min: number, max: number): Color => [
  random.between(min, max),
  random.between(min, max),
  random.between(min, max),
]
