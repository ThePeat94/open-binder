import { closeSync, openSync, writeSync } from 'node:fs'
import sharp from 'sharp'
import { type CardSpec, drawCard, drawThumb, makeCard } from '../bench/scan/card.ts'
import { DIFFICULTIES, takePhoto } from '../bench/scan/scene.ts'
import type { ScryfallCard } from '../server/scryfall.ts'
import { scryfallCard } from '../server/testing/cards.ts'
import type { Pixels } from '../shared/scan/hash.ts'

/** Files for the fake camera are played with 30 images per second. */
const IMAGES_PER_SECOND = 30
const PLAIN_TABLE = 3

const encode = ({ data, width, height }: Pixels) => sharp(data, { raw: { width, height, channels: 4 } })

/** A computer-made card. `seed` decides about picture, name, set, number and frame. */
export function madeUpCard(seed: number, overrides: Partial<ScryfallCard> = {}): ScryfallCard {
  const { name, look, setCode, number, language } = makeCard(seed)
  return scryfallCard({
    name,
    lang: language.toLowerCase(),
    set: setCode.toLowerCase(),
    collector_number: number,
    released_at: look === 'old' ? '2001-04-01' : '2020-04-01',
    frame: look === 'old' ? '1997' : '2015',
    border_color: look === 'borderless' ? 'borderless' : 'black',
    illustration_id: `art-${seed}`,
    image_uris: { thumb: `https://cards.scryfall.io/thumb/${seed}.webp` },
    prices: { eur: '1.50', eur_foil: '4.00' },
    ...overrides,
  })
}

/** Stands in for Scryfall's picture server. */
export const madeUpPictures: typeof fetch = async (url) => {
  const seed = Number(/(\d+)\.webp$/.exec(String(url))?.[1])
  return new Response(
    new Uint8Array(
      await encode(await drawThumb(await drawCard(makeCard(seed))))
        .webp()
        .toBuffer(),
    ),
  )
}

export async function photoOf(card: CardSpec | null, seed: number): Promise<Buffer> {
  const { photo } = await takePhoto(card && (await drawCard(card)), DIFFICULTIES.easy, seed)
  return encode(photo).jpeg({ quality: 75 }).toBuffer()
}

/** What a webcam sees of the same scene: more to the left and right, and the card is smaller. */
const asWebcamImage = (photo: Buffer) =>
  sharp(photo)
    .resize({ height: 988 })
    .extract({ left: 0, top: 134, width: 556, height: 720 })
    .extend({ left: 362, right: 362, extendWith: 'copy' })
    .jpeg({ quality: 80 })
    .toBuffer()

/** Writes a film in which the given cards, or just the table for null, are shown one after another. */
export async function writeFilm(
  path: string,
  scenes: [seed: number | null, seconds: number][],
  isWebcam: boolean,
): Promise<void> {
  const file = openSync(path, 'w')
  try {
    for (const [index, [seed, seconds]] of scenes.entries()) {
      const photo = await photoOf(seed === null ? null : makeCard(seed), seed === null ? PLAIN_TABLE : index)
      const image = isWebcam ? await asWebcamImage(photo) : photo
      for (let count = 0; count < seconds * IMAGES_PER_SECOND; count++) writeSync(file, image)
    }
  } finally {
    closeSync(file)
  }
}
