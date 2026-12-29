import sharp from 'sharp'
import type { Region } from '../../src/shared/scan/geometry.ts'
import type { Pixels } from '../../src/shared/scan/hash.ts'
import { paintArtwork } from './artwork.ts'
import { createRandom } from './random.ts'

sharp.concurrency(1)

export const CARD_WIDTH = 745
export const CARD_HEIGHT = 1040
const THUMB_WIDTH = 146
const THUMB_HEIGHT = 204

export const LOOKS = {
  modern: { left: 0.079, top: 0.113, right: 0.921, bottom: 0.553 },
  old: { left: 0.118, top: 0.093, right: 0.88, bottom: 0.535 },
  borderless: { left: 0, top: 0, right: 1, bottom: 1 },
} as const
export type Look = keyof typeof LOOKS

/** Real frames differ from the measures the scanner knows, so every card is off by up to one percent. */
const INACCURACY = 0.01

export type CardSpec = {
  artwork: number
  look: Look
  name: string
  setCode: string
  number: string
  setSize: number
  rarity: string
  language: string
  /** Since 2023 the rarity comes first and the size of the set is no longer printed. */
  numberStyle: 'with-size' | 'rarity-first' | 'old-line'
  whiteBorder: boolean
}

const SYLLABLES = [
  'ar',
  'bel',
  'cor',
  'dra',
  'el',
  'fen',
  'gar',
  'hal',
  'ir',
  'jor',
  'kel',
  'lor',
  'mir',
  'nor',
  'os',
  'per',
  'quil',
  'ros',
  'sar',
  'tor',
  'ul',
  'ven',
  'wyr',
  'xan',
  'yor',
  'zen',
]

export function makeCard(artwork: number, seed = artwork): CardSpec {
  const random = createRandom(seed + 7_000_000)
  const word = () => {
    const text = Array.from({ length: random.integer(2, 3) }, () => random.pick(SYLLABLES)).join('')
    return text.charAt(0).toUpperCase() + text.slice(1)
  }
  const look = random.pick<Look>(['modern', 'modern', 'modern', 'old', 'borderless'])
  const setSize = random.integer(120, 420)
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  return {
    artwork,
    look,
    name: `${word()} ${word()}`,
    setCode: Array.from({ length: 3 }, () => random.pick([...letters])).join(''),
    number: String(random.integer(1, setSize)),
    setSize,
    rarity: random.pick(['C', 'U', 'R', 'M']),
    language: random.pick(['EN', 'EN', 'EN', 'DE']),
    numberStyle: look === 'old' ? 'old-line' : random.pick(['with-size', 'rarity-first'] as const),
    whiteBorder: look === 'old' && random.chance(0.5),
  }
}

function illustrationOf(card: CardSpec): Region {
  const area = LOOKS[card.look]
  if (card.look === 'borderless') return area
  const random = createRandom(card.artwork + 3_000_000)
  const move = (edge: number) => edge + random.between(-INACCURACY, INACCURACY)
  return { left: move(area.left), top: move(area.top), right: move(area.right), bottom: move(area.bottom) }
}

export async function drawCard(card: CardSpec): Promise<Pixels> {
  const random = createRandom(card.artwork * 31 + card.number.length)
  const area = illustrationOf(card)
  const left = Math.round(area.left * CARD_WIDTH)
  const top = Math.round(area.top * CARD_HEIGHT)
  const width = Math.round(area.right * CARD_WIDTH) - left
  const height = Math.round(area.bottom * CARD_HEIGHT) - top
  const { rgb } = paintArtwork(card.artwork, width, height)
  const artwork = Buffer.from(Uint8ClampedArray.from(rgb).buffer)
  const { data } = await sharp({
    create: {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      channels: 3,
      background: card.whiteBorder ? '#f2f2ee' : '#0c0b0c',
    },
  })
    .composite([
      { input: Buffer.from(frame(card, random.pick(FRAMES))) },
      { input: artwork, raw: { width, height, channels: 3 }, left, top },
      { input: Buffer.from(texts(card)) },
    ])
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data, width: CARD_WIDTH, height: CARD_HEIGHT }
}

/** What Scryfall offers as the smallest image, with the losses of WebP. */
export async function drawThumb(card: Pixels): Promise<Pixels> {
  const webp = await sharp(card.data, { raw: { width: card.width, height: card.height, channels: 4 } })
    .resize(THUMB_WIDTH, THUMB_HEIGHT)
    .webp({ quality: 75 })
    .toBuffer()
  return { data: await sharp(webp).ensureAlpha().raw().toBuffer(), width: THUMB_WIDTH, height: THUMB_HEIGHT }
}

const FRAMES = ['#d9d3bd', '#a9c5dc', '#6d6670', '#d2957c', '#a3bfa2', '#cdb56d', '#b9c0c6']

const svg = (content: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}">${content}</svg>`

function frame(card: CardSpec, fill: string): string {
  if (card.look === 'borderless') return svg('')
  const random = createRandom(card.artwork + 5_000_000)
  const margin = (card.look === 'old' ? 38 : 30) + random.integer(-5, 5)
  const bottom = (card.look === 'old' ? 996 : 962) + random.integer(-5, 5)
  return svg(
    `<rect x="${margin}" y="${margin}" width="${CARD_WIDTH - 2 * margin}" height="${bottom - margin}" rx="14" fill="${fill}"/>`,
  )
}

function texts(card: CardSpec): string {
  const random = createRandom(card.artwork + card.name.length * 977)
  const onArt = card.look === 'borderless'
  const old = card.look === 'old'
  const ink = onArt ? '#ffffff' : '#161412'
  const rules = Array.from({ length: random.integer(2, 7) }, (_, line) => {
    const words = Array.from({ length: 7 }, () => random.pick(SYLLABLES) + random.pick(SYLLABLES)).join(' ')
    return `<text x="72" y="${690 + line * 34}" font-family="Liberation Serif" font-size="29" fill="${ink}">${words}</text>`
  })
  const box = onArt ? 'fill="#000" fill-opacity="0.55"' : 'fill="#efe9dc"'
  const shift = () => random.integer(-7, 7)
  const lineInk = card.whiteBorder ? '#1b1b1b' : '#f4f4f4'
  const [first, second] = collectorLines(card)
  const small = `font-family="Liberation Sans Narrow, Liberation Sans" font-weight="bold" fill="${lineInk}"`
  return svg(
    [
      old ? '' : `<rect x="${44 + shift()}" y="${48 + shift()}" width="657" height="${58 + shift()}" rx="12" ${box}/>`,
      old ? '' : `<rect x="${44 + shift()}" y="${588 + shift()}" width="657" height="${54 + shift()}" rx="12" ${box}/>`,
      `<rect x="56" y="${old ? 650 : 654}" width="633" height="${old ? 270 : 300}" ${box}/>`,
      `<text x="62" y="${old ? 82 : 89}" font-family="Liberation Serif" font-weight="bold" font-size="38" fill="${old ? '#fff' : ink}">${card.name}</text>`,
      `<text x="62" y="${old ? 606 : 626}" font-family="Liberation Serif" font-weight="bold" font-size="32" fill="${old ? '#fff' : ink}">Creature — Test</text>`,
      ...rules,
      card.numberStyle === 'old-line'
        ? `<text x="372" y="1016" text-anchor="middle" ${small} font-size="17">${first}</text>`
        : `<text x="46" y="986" ${small} font-size="19" letter-spacing="0.8">${first}</text>
           <text x="46" y="1007" ${small} font-size="19" letter-spacing="0.8">${second}</text>`,
    ].join(''),
  )
}

export function collectorLines(card: CardSpec): [string, string] {
  const three = card.number.padStart(3, '0')
  if (card.numberStyle === 'old-line') {
    return [`™ &amp; © 1993-2009 Wizards of the Coast LLC ${card.number}/${card.setSize}`, '']
  }
  const second = `${card.setCode} • ${card.language}  ${card.name.toUpperCase()}`
  return card.numberStyle === 'with-size'
    ? [`${three}/${card.setSize} ${card.rarity}`, second]
    : [`${card.rarity} ${three.padStart(4, '0')}`, second]
}

/** Only the illustration at the size of a thumb: enough for filling the index and a hundred times faster. */
export function drawPlainThumb(card: CardSpec): Pixels {
  const area = illustrationOf(card)
  const left = Math.round(area.left * THUMB_WIDTH)
  const top = Math.round(area.top * THUMB_HEIGHT)
  const width = Math.round(area.right * THUMB_WIDTH) - left
  const height = Math.round(area.bottom * THUMB_HEIGHT) - top
  const { rgb } = paintArtwork(card.artwork, width, height)
  const data = new Uint8ClampedArray(THUMB_WIDTH * THUMB_HEIGHT * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 3
      data.set(rgb.subarray(from, from + 3), ((y + top) * THUMB_WIDTH + x + left) * 4)
    }
  }
  return { data, width: THUMB_WIDTH, height: THUMB_HEIGHT }
}
