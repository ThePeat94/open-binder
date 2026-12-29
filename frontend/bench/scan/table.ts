import sharp from 'sharp'
import { CARD_RATIO, type Point, type Quad } from '../../src/shared/scan/geometry.ts'
import type { Pixels } from '../../src/shared/scan/hash.ts'
import { createRandom, type Random } from './random.ts'
import { BACKGROUNDS, type Difficulty, FRAME_HEIGHT, FRAME_WIDTH, layDown, photograph, type Thing } from './scene.ts'

/** The smallest and the largest card, as a share of the image's width. */
const SIZES = [0.34, 0.95] as const

export type WideShot = {
  photo: Pixels
  /** The card that lies on top and completely in the image. Its width is a share of the image's width. */
  card: { corners: Quad; width: number } | null
}

/**
 * The first card lies anywhere in the image. The others lie beside it like a pile or below it like the card before, and
 * between them all kinds of things that are no cards.
 */
export async function takeWideShot(cards: Pixels[], difficulty: Difficulty, seed: number): Promise<WideShot> {
  const random = createRandom(seed + 180_000_000)
  const width = random.between(...SIZES) * FRAME_WIDTH
  const height = width / CARD_RATIO
  const center = {
    x: random.between(width * 0.53, FRAME_WIDTH - width * 0.53),
    y: random.between(height * 0.53, FRAME_HEIGHT - height * 0.53),
  }
  const [main, ...others] = cards
  const things = await Promise.all(Array.from({ length: random.integer(1, 4) }, () => makeThing(random, width)))
  for (const picture of others) {
    const place = random.chance(0.5) ? beside(random, center, width) : below(random, center, width)
    things.push({ picture, corners: layDown(random, difficulty, place, width), isCard: true })
  }
  const corners = main && layDown(random, difficulty, center, width)
  if (main && corners) things.push({ picture: main, corners, isCard: true })
  return {
    photo: await photograph(random, random.pick(BACKGROUNDS), things, difficulty),
    card: corners ? { corners, width: width / FRAME_WIDTH } : null,
  }
}

function beside(random: Random, { x, y }: Point, width: number): Point {
  const height = width / CARD_RATIO
  const along = random.between(-0.5, 0.5)
  const away = random.between(1.08, 1.4) * (random.chance(0.5) ? 1 : -1)
  return random.chance(0.5)
    ? { x: x + away * width, y: y + along * height }
    : { x: x + along * width, y: y + away * height }
}

function below(random: Random, { x, y }: Point, width: number): Point {
  const angle = random.between(0, 2 * Math.PI)
  const distance = random.between(0.15, 0.9) * width
  return { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance }
}

/** `width` is in card widths, `turn` in degrees. */
const THINGS: ((random: Random) => { width: number; ratio: number; turn: number; svg: string })[] = [
  function letter(random) {
    const lines = Array.from({ length: 30 }, (_, line) => {
      const words = random.integer(line % 7 === 0 ? 0 : 200, 420)
      return `<rect x="40" y="${50 + line * 22}" width="${words}" height="${line % 7 === 1 ? 14 : 8}" fill="#333"/>`
    })
    return thing(random, [0.9, 2.2], 5 / 7, 30, `<rect width="500" height="100%" fill="#f3f1ea"/>${lines.join('')}`)
  },
  function deckBox(random) {
    const [outside, inside] = [color(random), color(random)]
    return thing(
      random,
      [0.7, 1.3],
      random.pick([CARD_RATIO, CARD_RATIO, 1.3, 0.5]),
      20,
      `<rect width="100%" height="100%" rx="10" fill="${outside}"/>
       <rect x="8%" y="8%" width="84%" height="${random.integer(20, 84)}%" fill="${inside}"/>`,
    )
  },
  function cardBack(random) {
    return thing(
      random,
      [1, 1],
      CARD_RATIO,
      20,
      `<rect width="100%" height="100%" rx="24" fill="#120d0b"/>
       <rect x="5%" y="4%" width="90%" height="92%" rx="16" fill="#7a4a24"/>
       <ellipse cx="50%" cy="50%" rx="38%" ry="40%" fill="#31415f"/>
       <ellipse cx="50%" cy="35%" rx="30%" ry="12%" fill="#c08a3e"/>`,
    )
  },
  function printedZones(random) {
    const zone = (x: number) =>
      `<rect x="${x}" y="5" width="140" height="195" rx="8" fill="none" stroke="#e8e2d0" stroke-width="3"/>`
    return thing(random, [3.4, 3.8], 500 / 205, 3, zone(10) + zone(180) + zone(350))
  },
  function hand(random) {
    const finger = (x: number, y: number, length: number) =>
      `<rect x="${x}" y="${y}" width="62" height="${length}" rx="31" fill="#c99a7d"/>`
    return thing(
      random,
      [0.8, 1.4],
      0.8,
      180,
      `<ellipse cx="250" cy="440" rx="190" ry="185" fill="#c4937a"/>${finger(90, 90, 340)}${finger(170, 30, 380)}
       ${finger(250, 40, 380)}${finger(330, 110, 320)}`,
    )
  },
  function holder(random) {
    const shade = random.pick(['#1b1c1e', '#e6e6e6', '#8a6a48'])
    return thing(
      random,
      [1.3, 1.8],
      0.75,
      2,
      `<path d="M0 0H70V600H430V0H500V667H0Z" fill="${shade}"/><path d="M70 0V600H430" fill="none" stroke="#777" stroke-width="6"/>`,
    )
  },
]

const color = (random: Random) =>
  `rgb(${random.integer(10, 240)}, ${random.integer(10, 240)}, ${random.integer(10, 240)})`

function thing(random: Random, [min, max]: [number, number], ratio: number, turn: number, content: string) {
  const size = `width="500" height="${Math.round(500 / ratio)}"`
  return {
    width: random.between(min, max),
    ratio,
    turn,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" ${size}>${content}</svg>`,
  }
}

async function makeThing(random: Random, cardWidth: number): Promise<Thing> {
  const { width, ratio, turn, svg } = random.pick(THINGS)(random)
  const center = { x: random.next() * FRAME_WIDTH, y: random.next() * FRAME_HEIGHT }
  const corners = layDown(random, { rotation: turn, perspective: 0.02 }, center, width * cardWidth, ratio)
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { picture: { data, width: info.width, height: info.height }, corners, isCard: false }
}
