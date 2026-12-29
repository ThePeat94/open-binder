import { closeSync, mkdtempSync, openSync, rmSync, writeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { drawCard, makeCard } from '../bench/scan/card.ts'
import { FRAME_HEIGHT, FRAME_WIDTH, GUIDE } from '../bench/scan/scene.ts'
import { encode, madeUpPictures, photoOf } from './cardPictures.ts'
import { test as base } from './fixtures.ts'

/** Files for the fake camera are played with 30 images per second. */
const IMAGES_PER_SECOND = 30
const PLAIN_TABLE = 3

export const CAMERAS = { phone: { width: 1080, height: 1920 }, desktop: { width: 1280, height: 720 } }
export type Camera = keyof typeof CAMERAS

/** The card lies in the middle of the image and nearly fills it. Null is an empty table. */
export type Held = number | null
/** `width` is a share of the shorter side of the camera image, `x` and `y` are where the middle is, from 0 to 1. */
export type Lying = { seed: number; width: number; x: number; y: number; turn?: number }
type Scene = [content: Held | Lying[], seconds: number]

/** Shows the scenes to the page as its camera. */
export const testWithFilm = (scenes: Scene[]) =>
  base.extend<object, { film: string }>({
    film: [
      // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
      async ({}, use, { project }) => {
        const directory = mkdtempSync(join(tmpdir(), 'deck-tracker-film-'))
        const film = join(directory, 'cards.mjpeg')
        await writeFilm(film, scenes, project.name === 'desktop' ? 'desktop' : 'phone')
        await use(film)
        rmSync(directory, { recursive: true })
      },
      { scope: 'worker' },
    ],
    launchOptions: [
      async ({ film }, use) =>
        use({
          executablePath: process.env.CHROMIUM_PATH,
          args: [
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            `--use-file-for-fake-video-capture=${film}`,
          ],
        }),
      { scope: 'worker' },
    ],
    // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured first argument
    pictures: async ({}, use) => use(madeUpPictures),
  })

async function writeFilm(path: string, scenes: Scene[], camera: Camera): Promise<void> {
  const file = openSync(path, 'w')
  try {
    for (const [index, [content, seconds]] of scenes.entries()) {
      const image = await imageOf(content, index, camera)
      for (let count = 0; count < seconds * IMAGES_PER_SECOND; count++) writeSync(file, image)
    }
  } finally {
    closeSync(file)
  }
}

/** What the camera sees. `seed` changes how the card in the middle is held. */
export const imageOf = (content: Held | Lying[], seed: number, camera: Camera): Promise<Buffer> =>
  Array.isArray(content) ? layOut(content, camera) : hold(content, seed, camera)

async function hold(card: Held, seed: number, camera: Camera): Promise<Buffer> {
  const { width, height } = CAMERAS[camera]
  const photo = await photoOf(card === null ? null : makeCard(card), card === null ? PLAIN_TABLE : seed)
  const scale = Math.min(width, height * (GUIDE.width / GUIDE.height)) / GUIDE.width / 1.2
  const scaled = { width: Math.round(FRAME_WIDTH * scale), height: Math.round(FRAME_HEIGHT * scale) }
  const wide = await sharp(photo)
    .resize(scaled)
    .extend({ top: height, bottom: height, left: width, right: width, extendWith: 'copy' })
    .toBuffer()
  const left = Math.round(width + (scaled.width - width) / 2)
  const top = Math.round(height + (scaled.height - height) / 2)
  return sharp(wide).extract({ left, top, width, height }).jpeg({ quality: 80 }).toBuffer()
}

/** The later cards lie on top of the earlier ones. */
async function layOut(cards: Lying[], camera: Camera): Promise<Buffer> {
  const { width, height } = CAMERAS[camera]
  const layers = cards.map(async ({ seed, width: share, x, y, turn = 0 }) => {
    const card = await encode(await drawCard(makeCard(seed)))
      .resize(Math.round(share * Math.min(width, height)))
      .png()
      .toBuffer()
    const turned = sharp(card).rotate(turn, { background: '#0000' }).png()
    const { data, info } = await turned.toBuffer({ resolveWithObject: true })
    return { input: data, left: Math.round(x * width - info.width / 2), top: Math.round(y * height - info.height / 2) }
  })
  return sharp({ create: { width, height, channels: 3, background: '#8f7a63' } })
    .composite(await Promise.all(layers))
    .jpeg({ quality: 80 })
    .toBuffer()
}
