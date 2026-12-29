import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { drawCard, drawThumb, makeCard } from '../../../../bench/scan/card.ts'
import { DIFFICULTIES, GUIDE, takePhoto } from '../../../../bench/scan/scene.ts'
import { createHashIndex, type Nearest } from '../../../../server/scan/nearest.ts'
import type { Point, Quad } from '../../../../shared/scan/geometry.ts'
import { type Brightness, brightnessOf, hashArtwork, type Pixels } from '../../../../shared/scan/hash.ts'
import { cutCollectorLine } from './collectorLine.ts'
import { SEARCH_HEIGHT, SEARCH_WIDTH, searchArea, toPhoto } from './locate.ts'
import { createSteadyCheck } from './steady.ts'
import { findViews, type View } from './views.ts'

const AREA = searchArea(GUIDE)

async function toSearchImage(photo: Pixels): Promise<Brightness> {
  const data = await sharp(photo.data, { raw: { width: photo.width, height: photo.height, channels: 4 } })
    .extract({
      left: Math.round(AREA.x),
      top: Math.round(AREA.y),
      width: Math.round(AREA.width),
      height: Math.round(AREA.height),
    })
    .resize(SEARCH_WIDTH, SEARCH_HEIGHT, { fit: 'fill' })
    .raw()
    .toBuffer()
  return brightnessOf({ data, width: SEARCH_WIDTH, height: SEARCH_HEIGHT })
}

const hashOf = async (artwork: number) => hashArtwork(brightnessOf(await drawThumb(await drawCard(makeCard(artwork)))))

describe('a photo of a card', () => {
  it('leads to the right artwork, the corners and the collector line', async () => {
    const picture = await drawCard(makeCard(1))
    const index = createHashIndex<number>()
    for (const artwork of [2, 3, 4]) index.add(artwork, await hashOf(artwork))
    index.add(1, await hashOf(1))

    const { photo, card: corners } = await takePhoto(picture, DIFFICULTIES.normal, 1)
    const views = findViews(await toSearchImage(photo))
    const matches = index.nearest(
      views.map(({ hash }) => hash),
      70,
      10,
    )
    expect(matches.map(({ key }) => key)).toEqual([1])
    const { distance, hash } = matches[0] as Nearest<number>
    expect(distance).toBeLessThan(40)

    const found = toPhoto((views[hash] as View).corners, AREA)
    const errors = found.map(({ x, y }, number) => {
      const corner = (corners as Quad)[number] as Point
      return Math.hypot(x - corner.x, y - corner.y)
    })
    expect(Math.max(...errors)).toBeLessThan(25)

    const line = cutCollectorLine(photo, found, 'corner')
    const levels = line.data.filter((_, position) => position % 4 === 0)
    const dark = levels.filter((level) => level < 100).length / levels.length
    expect(dark).toBeGreaterThan(0.02)
    expect(dark).toBeLessThan(0.3)
  })
})

describe('createSteadyCheck', () => {
  const plain = (level: (x: number) => number): Pixels => {
    const data = new Uint8ClampedArray(SEARCH_WIDTH * SEARCH_HEIGHT * 4)
    for (let index = 0; index < data.length; index++) data[index] = level(Math.floor(index / 4) % SEARCH_WIDTH)
    return { data, width: SEARCH_WIDTH, height: SEARCH_HEIGHT }
  }

  it('accepts noise but not a moving edge', () => {
    const isSteady = createSteadyCheck()
    expect(isSteady(plain((x) => (x < 100 ? 30 : 200)))).toBe(false)
    expect(isSteady(plain((x) => (x < 100 ? 31 : 199)))).toBe(true)
    expect(isSteady(plain((x) => (x < 140 ? 30 : 200)))).toBe(false)
    expect(isSteady(plain((x) => (x < 140 ? 30 : 200)))).toBe(true)
  })
})
