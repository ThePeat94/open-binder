import sharp from 'sharp'
import { vi } from 'vitest'
import { paintArtwork } from '../../bench/scan/artwork.ts'
import { brightnessOf, formatHash, hashArtwork } from '../../shared/scan/hash.ts'
import type { ScryfallCard } from '../scryfall.ts'
import { scryfallCard } from './cards.ts'

const WIDTH = 146
const HEIGHT = 204

const paint = (seed: number) =>
  sharp(Uint8ClampedArray.from(paintArtwork(seed, WIDTH, HEIGHT).rgb), {
    raw: { width: WIDTH, height: HEIGHT, channels: 3 },
  })

export async function photoHash(seed: number): Promise<string> {
  const data = await paint(seed).linear(0.8, 12).blur(1).ensureAlpha().raw().toBuffer()
  return formatHash(hashArtwork(brightnessOf({ data, width: WIDTH, height: HEIGHT })))
}

export const thumb = (seed: number) => `https://cards.scryfall.io/thumb/${seed}.webp`

export const cardWithPicture = (seed: number, overrides: Partial<ScryfallCard> = {}) =>
  scryfallCard({ illustration_id: `art-${seed}`, image_uris: { thumb: thumb(seed) }, frame: '2015', ...overrides })

/** Answers with a made-up picture for every thumb, or with the given status. */
export const fakePictures = (broken: Record<string, number> = {}) =>
  vi.fn(async (input: string | URL | Request) => {
    const url = String(input)
    const status = broken[url] ?? 200
    if (status !== 200) return new Response('', { status })
    const seed = Number(/(\d+)\.webp$/.exec(url)?.[1])
    return new Response(new Uint8Array(await paint(seed).webp().toBuffer()))
  })
