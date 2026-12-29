import sharp from 'sharp'
import { type CardSpec, drawCard, drawThumb, makeCard } from '../bench/scan/card.ts'
import { DIFFICULTIES, takePhoto } from '../bench/scan/scene.ts'
import type { ScryfallCard } from '../server/scryfall.ts'
import { scryfallCard } from '../server/testing/cards.ts'
import type { Pixels } from '../shared/scan/hash.ts'

export const encode = ({ data, width, height }: Pixels) => sharp(data, { raw: { width, height, channels: 4 } })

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
