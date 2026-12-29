import { describe, expect, it } from 'vitest'
import { drawCard, drawThumb, makeCard } from '../../../../bench/scan/card.ts'
import { createHashIndex, type Nearest } from '../../../../bench/scan/matching.ts'
import { openPhoto } from '../../../../bench/scan/photo.ts'
import { DIFFICULTIES, takePhoto } from '../../../../bench/scan/scene.ts'
import { takeWideShot } from '../../../../bench/scan/table.ts'
import type { Point, Quad } from '../../../../shared/scan/geometry.ts'
import {
  type Brightness,
  brightnessOf,
  differentBits,
  hashArtwork,
  type Pixels,
  parseHash,
} from '../../../../shared/scan/hash.ts'
import { cutCollectorLine } from './collectorLine.ts'
import { placeOf } from './place.ts'
import { createSearch } from './search.ts'
import { createSteadyCheck } from './steady.ts'
import type { Look, View } from './vision.ts'

const hashOf = async (artwork: number) => hashArtwork(brightnessOf(await drawThumb(await drawCard(makeCard(artwork)))))
const wholeOf = ({ width, height }: Pixels) => ({ x: 0, y: 0, width, height })

async function indexOf(...artworks: number[]) {
  const index = createHashIndex<number>()
  for (const artwork of artworks) index.add(artwork, await hashOf(artwork))
  return index
}

const farthest = (found: Quad, real: Quad) =>
  Math.max(...found.map(({ x, y }, corner) => Math.hypot(x - (real[corner] as Point).x, y - (real[corner] as Point).y)))

describe('a photo of a card', () => {
  it('leads to the right artwork, the corners and the collector line', async () => {
    const index = await indexOf(1, 2, 3, 4)
    const { photo, card } = await takePhoto(await drawCard(makeCard(1)), DIFFICULTIES.normal, 1)
    const look = (await createSearch()(openPhoto(photo), true, wholeOf(photo), { known: [] })) as Look
    const views = look.found[0] as View[]
    const matches = index.nearest(
      views.map(({ hash }) => parseHash(hash)),
      70,
      10,
    )
    expect(matches.map(({ key }) => key)).toEqual([1])
    const { distance, hash } = matches[0] as Nearest<number>
    expect(distance).toBeLessThan(40)

    const { corners } = views[hash] as View
    expect(farthest(corners, card as Quad)).toBeLessThan(25)

    const line = cutCollectorLine(photo, corners, 'corner')
    const levels = line.data.filter((_, position) => position % 4 === 0)
    const dark = levels.filter((level) => level < 100).length / levels.length
    expect(dark).toBeGreaterThan(0.02)
    expect(dark).toBeLessThan(0.3)
  })
})

describe('a small card at the edge, beside a card back and a letter', () => {
  const PLACE = 13
  const shoot = async (artwork: number) => {
    const { photo, card } = await takeWideShot([await drawCard(makeCard(artwork))], DIFFICULTIES.easy, PLACE)
    return { photo, corners: card?.corners as Quad }
  }

  it('is found, and later only searched again when another one lies there', async () => {
    const search = createSearch()
    const { photo, corners } = await shoot(1)
    const look = (await search(openPhoto(photo), true, wholeOf(photo), { known: [] })) as Look
    const index = await indexOf(1)
    const [match] = look.found.flatMap((views) =>
      index
        .nearest(
          views.map(({ hash }) => parseHash(hash)),
          46,
          1,
        )
        .map(({ hash }) => views[hash] as View),
    )
    expect(farthest(match?.corners as Quad, corners)).toBeLessThan(0.05 * placeOf(corners).width)

    const second = await search(openPhoto(photo), true, wholeOf(photo), { known: [], again: [(match as View).corners] })
    expect(second?.found[0]?.[0]?.corners).toEqual((match as View).corners)
    expect(differentBits(parseHash(second?.found[0]?.[0]?.hash ?? ''), await hashOf(1))).toBeLessThan(46)

    const known = [{ ...(match as View), maxChange: 45 }]
    const again = await search(openPhoto(photo), true, wholeOf(photo), { known })
    expect(again).toMatchObject({ still: [expect.any(String)], hasChanged: false })
    expect(await search(openPhoto(photo), true, wholeOf(photo), { known, onlyChanges: true })).toBeNull()
    const { photo: other } = await shoot(2)
    const next = await search(openPhoto(other), true, wholeOf(other), { known, onlyChanges: true })
    expect(next).toMatchObject({ still: [null], hasChanged: true })
  })

  it('is left out when its middle is not on the screen', async () => {
    const { photo } = await shoot(1)
    const left = { x: 0, y: 0, width: 700, height: photo.height }
    const look = (await createSearch()(openPhoto(photo), true, left, { known: [] })) as Look
    const middles = look.found.flat().map(({ corners }) => placeOf(corners).x)
    expect(Math.max(0, ...middles)).toBeLessThan(720)
  })
})

describe('createSteadyCheck', () => {
  const [WIDTH, HEIGHT] = [140, 250]
  const plain = (level: (x: number, y: number) => number): Brightness => ({
    values: Float32Array.from({ length: WIDTH * HEIGHT }, (_, at) => level(at % WIDTH, Math.floor(at / WIDTH))),
    width: WIDTH,
    height: HEIGHT,
  })

  it('accepts noise but not a moving edge', () => {
    const isSteady = createSteadyCheck()
    expect(isSteady(plain((x) => (x < 50 ? 30 : 200)))).toBe(false)
    expect(isSteady(plain((x) => (x < 50 ? 31 : 199)))).toBe(true)
    expect(isSteady(plain((x) => (x < 70 ? 30 : 200)))).toBe(false)
    expect(isSteady(plain((x) => (x < 70 ? 30 : 200)))).toBe(true)
  })

  it('notices a small card in a corner', () => {
    const isSteady = createSteadyCheck()
    isSteady(plain(() => 100))
    expect(isSteady(plain((x, y) => (x < 46 && y < 64 ? 130 : 100)))).toBe(false)
  })
})
