import sharp from 'sharp'
import { CARD_RATIO, type Point, projectionFrom, type Quad } from '../../src/shared/scan/geometry.ts'
import type { Pixels } from '../../src/shared/scan/hash.ts'
import { createNoise } from './artwork.ts'
import { createRandom, type Random } from './random.ts'

sharp.concurrency(1)

export const FRAME_WIDTH = 1080
export const FRAME_HEIGHT = 1920
const GUIDE_WIDTH = Math.round(FRAME_WIDTH * 0.78)

/** Where the app draws the frame in which the card should be held. */
export const GUIDE = {
  x: (FRAME_WIDTH - GUIDE_WIDTH) / 2,
  y: (FRAME_HEIGHT - GUIDE_WIDTH / CARD_RATIO) / 2,
  width: GUIDE_WIDTH,
  height: GUIDE_WIDTH / CARD_RATIO,
}

/** How careless the photo is. All sizes are shares of the card width, angles in degrees. */
export type Difficulty = {
  shift: number
  zoom: number
  rotation: number
  perspective: number
  blur: number
  motion: number
  noise: number
  exposure: number
  tint: number
  glare: number
}

export const DIFFICULTIES = {
  easy: {
    shift: 0.02,
    zoom: 0.02,
    rotation: 1,
    perspective: 0.01,
    blur: 0.8,
    motion: 0,
    noise: 4,
    exposure: 0.15,
    tint: 0.05,
    glare: 0,
  },
  normal: {
    shift: 0.045,
    zoom: 0.05,
    rotation: 3,
    perspective: 0.025,
    blur: 1.6,
    motion: 3,
    noise: 8,
    exposure: 0.35,
    tint: 0.12,
    glare: 0.35,
  },
  hard: {
    shift: 0.08,
    zoom: 0.09,
    rotation: 6,
    perspective: 0.05,
    blur: 3,
    motion: 8,
    noise: 14,
    exposure: 0.55,
    tint: 0.2,
    glare: 0.7,
  },
} satisfies Record<string, Difficulty>

type Range = [number, number]
/** Strength of the pattern, then the range of red, green and blue. */
const TABLES = {
  desk: [12, [110, 190], [100, 170], [80, 160]],
  dark: [8, [8, 34], [8, 34], [10, 38]],
  wood: [35, [120, 180], [80, 120], [45, 80]],
  playmat: [130, [40, 200], [40, 200], [40, 200]],
  white: [6, [215, 245], [215, 245], [210, 240]],
} satisfies Record<string, [number, Range, Range, Range]>
type Background = keyof typeof TABLES
export const BACKGROUNDS = Object.keys(TABLES) as Background[]

const noiseSource = createRandom(4711)
const NOISE = Float32Array.from({ length: 99_991 }, () => noiseSource.normal())

export type Scene = { photo: Pixels; card: Quad | null; background: Background }

/** The card is held into the frame of the app, as well as the difficulty allows. */
export async function takePhoto(card: Pixels | null, difficulty: Difficulty, seed: number): Promise<Scene> {
  const random = createRandom(seed + 90_000_000)
  const background = random.pick(BACKGROUNDS)
  const corners = card ? placeCard(random, difficulty) : null
  const things = card && corners ? [{ picture: card, corners, isCard: true }] : []
  return { photo: await photograph(random, background, things, difficulty), card: corners, background }
}

/** Something flat on the table. Pixels of the picture that are not opaque show what lies below. */
export type Thing = { picture: Pixels; corners: Quad; isCard: boolean }

/** The later a thing comes in the list, the higher it lies. */
export async function photograph(
  random: Random,
  background: Background,
  things: Thing[],
  difficulty: Difficulty,
): Promise<Pixels> {
  const raster = await paintTable(random, background)
  const layers = things.toReversed().map((thing) => ({ ...thing, project: projectionFrom(thing.corners) }))
  const exposure = 1 + random.between(-difficulty.exposure, difficulty.exposure * 0.7)
  const gains = [1 + random.between(-1, 1) * difficulty.tint, 1, 1 + random.between(-1, 1) * difficulty.tint]
  const light = { x: random.between(-0.3, 0.3), y: random.between(-0.3, 0.3) }
  const glare = random.chance(0.5) ? difficulty.glare : 0
  const spot = { x: random.next(), y: random.next(), size: random.between(0.08, 0.25) }

  for (let y = 0; y < FRAME_HEIGHT; y++) {
    for (let x = 0; x < FRAME_WIDTH; x++) {
      const at = (y * FRAME_WIDTH + x) * 3
      let shine = 0
      for (const { picture, isCard, project } of layers) {
        const position = project(x + 0.5, y + 0.5)
        if (isCard ? !insideCard(position) : !isOpaque(picture, position)) continue
        copyPixel(picture, position.x * picture.width - 0.5, position.y * picture.height - 0.5, raster, at)
        const distance = ((position.x - spot.x) ** 2 + (position.y - spot.y) ** 2) / spot.size ** 2
        shine = glare * 255 * Math.exp(-distance)
        break
      }
      const lighting = exposure * (1 + light.x * (x / FRAME_WIDTH - 0.5) + light.y * (y / FRAME_HEIGHT - 0.5))
      for (let channel = 0; channel < 3; channel++) {
        raster[at + channel] = (raster[at + channel] as number) * lighting * (gains[channel] as number) + shine
      }
    }
  }

  const blurred = await sharp(raster, { raw: { width: FRAME_WIDTH, height: FRAME_HEIGHT, channels: 3 } })
    .blur(Math.max(0.3, random.between(0.5, 1) * difficulty.blur))
    .raw()
    .toBuffer()
  const moved = smear(blurred, Math.round(random.next() * difficulty.motion), random.chance(0.5))
  const start = random.integer(0, NOISE.length)
  const grain = random.between(0.5, 1) * difficulty.noise
  for (let index = 0; index < moved.length; index++) {
    moved[index] = Math.max(
      0,
      Math.min(255, (moved[index] as number) + (NOISE[(index + start) % NOISE.length] as number) * grain),
    )
  }
  const jpeg = await sharp(moved, { raw: { width: FRAME_WIDTH, height: FRAME_HEIGHT, channels: 3 } })
    .jpeg({ quality: 80 })
    .toBuffer()
  const data = await sharp(jpeg).ensureAlpha().raw().toBuffer()
  return { data, width: FRAME_WIDTH, height: FRAME_HEIGHT }
}

function placeCard(random: Random, difficulty: Difficulty): Quad {
  const x = FRAME_WIDTH / 2 + random.between(-1, 1) * difficulty.shift * GUIDE_WIDTH
  const y = FRAME_HEIGHT / 2 + random.between(-1, 1) * difficulty.shift * GUIDE_WIDTH
  const width = GUIDE_WIDTH * (1 + random.between(-1, 0.6) * difficulty.zoom)
  return layDown(random, difficulty, { x, y }, width)
}

/** The corners of something with the shape of a card, crooked as far as the difficulty allows. */
export function layDown(
  random: Random,
  { rotation, perspective }: Pick<Difficulty, 'rotation' | 'perspective'>,
  center: Point,
  width: number,
  ratio = CARD_RATIO,
): Quad {
  const angle = (random.between(-1, 1) * rotation * Math.PI) / 180
  const corner = (dx: number, dy: number): Point => {
    const x = (dx + random.between(-1, 1) * perspective) * width
    const y = (dy + random.between(-1, 1) * perspective) * (width / ratio)
    return {
      x: center.x + x * Math.cos(angle) - y * Math.sin(angle),
      y: center.y + x * Math.sin(angle) + y * Math.cos(angle),
    }
  }
  return [corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5)]
}

function insideCard({ x, y }: Point): boolean {
  if (x < 0 || y < 0 || x > 1 || y > 1) return false
  const radius = 0.048
  const dx = Math.max(0, radius - Math.min(x, 1 - x))
  const dy = Math.max(0, radius - Math.min(y, 1 - y) / CARD_RATIO)
  return Math.hypot(dx, dy) <= radius
}

function isOpaque({ data, width, height }: Pixels, { x, y }: Point): boolean {
  if (x < 0 || y < 0 || x >= 1 || y >= 1) return false
  return (data[(Math.floor(y * height) * width + Math.floor(x * width)) * 4 + 3] as number) > 127
}

const TABLE_SCALE = 5

async function paintTable(random: Random, kind: Background): Promise<Uint8ClampedArray> {
  const noise = createNoise(random, 0.6)
  const other = createNoise(random, 0.6)
  const [strength, ...ranges] = TABLES[kind]
  const [red, green, blue] = ranges.map(([min, max]) => random.between(min, max)) as [number, number, number]
  const width = FRAME_WIDTH / TABLE_SCALE
  const height = FRAME_HEIGHT / TABLE_SCALE
  const small = new Uint8ClampedArray(width * height * 3)
  for (let index = 0; index < width * height; index++) {
    const u = (index % width) / width
    const v = Math.floor(index / width) / height
    const tone = noise(u, kind === 'wood' ? v * 0.06 : v) * strength
    const shift = kind === 'playmat' ? other(u, v) * 90 : 0
    small.set([red + tone + shift, green + tone, blue + tone - shift], index * 3)
  }
  const large = await sharp(small, { raw: { width, height, channels: 3 } })
    .resize(FRAME_WIDTH, FRAME_HEIGHT)
    .raw()
    .toBuffer()
  return new Uint8ClampedArray(large)
}

function copyPixel({ data, width, height }: Pixels, x: number, y: number, target: Uint8ClampedArray, to: number): void {
  const left = Math.min(width - 2, Math.max(0, Math.floor(x)))
  const top = Math.min(height - 2, Math.max(0, Math.floor(y)))
  const fx = Math.min(1, Math.max(0, x - left))
  const fy = Math.min(1, Math.max(0, y - top))
  const at = (top * width + left) * 4
  const below = at + width * 4
  for (let channel = 0; channel < 3; channel++) {
    const upper = (data[at + channel] as number) * (1 - fx) + (data[at + 4 + channel] as number) * fx
    const lower = (data[below + channel] as number) * (1 - fx) + (data[below + 4 + channel] as number) * fx
    target[to + channel] = upper * (1 - fy) + lower * fy
  }
}

function smear(data: Buffer, length: number, sideways: boolean): Buffer {
  if (length < 2) return data
  const step = (sideways ? 1 : FRAME_WIDTH) * 3
  const result = Buffer.alloc(data.length)
  for (let index = 0; index < data.length; index++) {
    let sum = 0
    for (let offset = 0; offset < length; offset++)
      sum += data[Math.min(data.length - 1, index + offset * step)] as number
    result[index] = sum / length
  }
  return result
}
