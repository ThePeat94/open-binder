import { isMainThread } from 'node:worker_threads'
import sharp from 'sharp'
import { createWorker, PSM } from 'tesseract.js'
import { rateMatch } from '../../server/scan/match.ts'
import { createHashIndex } from '../../server/scan/nearest.ts'
import { ocrDirectories } from '../../server/scan/ocrFiles.ts'
import type { Rectangle } from '../../shared/scan/geometry.ts'
import {
  type Brightness,
  brightnessOf,
  HASH_WORDS,
  type Hash,
  hashArtwork,
  type Pixels,
} from '../../shared/scan/hash.ts'
import { cutCollectorLine } from '../../web/features/scan/vision/collectorLine.ts'
import { SEARCH_HEIGHT, SEARCH_WIDTH, searchArea, toPhoto } from '../../web/features/scan/vision/locate.ts'
import { choosePrinting } from '../../web/features/scan/vision/printing.ts'
import { findViews } from '../../web/features/scan/vision/views.ts'
import { drawCard, drawPlainThumb, drawThumb, makeCard } from './card.ts'
import { defineTask, parallel } from './parallel.ts'
import { DIFFICULTIES, GUIDE, takePhoto } from './scene.ts'
import { takeWideShot } from './table.ts'

/** Everything here is computer-made. The numbers show whether a change helps, not how well real cards are recognised. */
const PHOTOS = Number(process.argv[2] ?? 300)
const ARTWORKS = Number(process.argv[3] ?? 50_000)
/** Another start gives cards, tables and light that no threshold was ever adjusted to. */
const FIRST_SEED = Number(process.argv[4] ?? 1)
/** Every tenth photo shows only the table. */
const EMPTY_EVERY = 10
const LEVELS = ['easy', 'normal', 'hard'] as const
const FAR = 200

/** So many cards lie in the picture. They get their numbers in the index in steps of this size. */
const NEXT_CARD = 1000
/** Held into the frame of the app, alone anywhere on a table full of other things, or together with other cards. */
const SITUATIONS = ['held', 'anywhere', 'several'] as const

type Row = {
  situation: (typeof SITUATIONS)[number]
  level: (typeof LEVELS)[number]
  isEmpty: boolean
  /** Distance of the card, and of the closest other one at the same place. */
  own: number
  other: number
  /** Distance of the closest artwork that is not in the picture at all. */
  stranger: number
  printing: 'certain' | 'likely' | 'unread' | 'wrong, certain' | 'wrong, likely'
  viewsTime: number
  matchTime: number
  readTime: number
}

await defineTask('hash', () => (index) => hashArtwork(brightnessOf(drawPlainThumb(makeCard(FIRST_SEED + index)))))

await defineTask('photo', async (shared) => {
  const words = new Uint32Array(shared)
  const index = createHashIndex<number>()
  for (let artwork = 0; artwork < ARTWORKS; artwork++) {
    index.add(artwork, words.slice(artwork * HASH_WORDS, (artwork + 1) * HASH_WORDS))
  }
  const reader = await createWorker('eng', 1, { langPath: ocrDirectories.language, cacheMethod: 'none' })
  await reader.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, user_defined_dpi: '300' })

  return async (task): Promise<Row> => {
    const situation = SITUATIONS[Math.floor(task / PHOTOS)] as Row['situation']
    const number = task % PHOTOS
    const level = LEVELS[number % LEVELS.length] as Row['level']
    const isEmpty = number % EMPTY_EVERY === EMPTY_EVERY - 1
    const seed = FIRST_SEED - 1 + number
    const card = makeCard(FIRST_SEED + number)
    const picture = await drawCard(card)
    const visible = situation === 'several' ? [0, 1, 2, 3].slice(0, 2 + (number % 3)) : [0]
    const keys = isEmpty ? [] : visible.map((position) => number + position * NEXT_CARD)
    const pictures = await Promise.all(
      keys.map((key) => (key === number ? picture : drawCard(makeCard(FIRST_SEED + key)))),
    )
    const { photo } =
      situation === 'held'
        ? await takePhoto(pictures[0] ?? null, DIFFICULTIES[level], seed)
        : await takeWideShot(pictures, DIFFICULTIES[level], seed)

    const area = searchArea(GUIDE)
    const image = await cutSearchImage(photo, area)
    const start = cpuTime()
    const views = findViews(image)
    const viewsDone = cpuTime()
    const nearest = index.nearest(
      views.map(({ hash }) => hash),
      FAR,
      50,
    )
    const matchDone = cpuTime()
    const thumb = hashArtwork(brightnessOf(await drawThumb(picture)))
    const distances = views.map(({ hash }) => difference(hash, thumb))
    const own = isEmpty ? FAR : Math.min(...distances)
    const other = nearest.find(({ key }) => key !== number)?.distance ?? FAR
    const stranger = nearest.find(({ key }) => !keys.includes(key))?.distance ?? FAR

    const row = {
      ...{ situation, level, isEmpty, own, other, stranger },
      viewsTime: viewsDone - start,
      matchTime: matchDone - viewsDone,
    }
    const view = views[distances.indexOf(own)]
    if (!view || rateMatch(own, other) === 'none') return { ...row, printing: 'unread', readTime: 0 }

    const line = cutCollectorLine(photo, toPhoto(view.corners, area), card.look === 'old' ? 'bottom' : 'corner')
    const png = await sharp(line.data, { raw: { width: line.width, height: line.height, channels: 4 } })
      .png()
      .toBuffer()
    const readStart = performance.now()
    const { data } = await reader.recognize(png)
    const readTime = performance.now() - readStart
    const right = { id: 'right', setCode: card.setCode.toLowerCase(), collectorNumber: card.number }
    const others = Array.from({ length: 5 }, (_, offset) => {
      const { setCode, number: collectorNumber } = makeCard(FIRST_SEED + number + (offset + 1) * 1000)
      return { id: 'wrong', setCode: setCode.toLowerCase(), collectorNumber }
    })
    const choice = choosePrinting([...others, right], data.text)
    if (!choice) return { ...row, printing: 'unread', readTime }
    const rating = choice.isCertain ? 'certain' : 'likely'
    return { ...row, printing: choice.printing === right ? rating : `wrong, ${rating}`, readTime }
  }
})

if (isMainThread) {
  const hashes = await parallel<Hash>(import.meta.filename, 'hash', ARTWORKS)
  const words = new Uint32Array(new SharedArrayBuffer(ARTWORKS * HASH_WORDS * 4))
  hashes.forEach((hash, index) => {
    words.set(hash, index * HASH_WORDS)
  })
  const count = PHOTOS * SITUATIONS.length
  const rows = await parallel<Row>(import.meta.filename, 'photo', count, words.buffer)
  console.log(`\n${PHOTOS} synthetic photos each, ${ARTWORKS} artworks in the index, seeds from ${FIRST_SEED}`)
  const groups = SITUATIONS.flatMap((situation) => LEVELS.map((level) => ({ situation, level })))
  console.table(
    Object.fromEntries(
      groups.map(({ situation, level }) => {
        const own = rows.filter((row) => row.situation === situation && row.level === level && !row.isEmpty)
        const read = own.filter(({ readTime }) => readTime > 0)
        return [
          `${situation}, ${level}`,
          {
            photos: own.length,
            sure: share(own, (row) => rateMatch(row.own, row.other) === 'sure'),
            'right, but unsure': share(own, (row) => row.own < row.other && rateMatch(row.own, row.other) === 'unsure'),
            'printing certain': share(read, ({ printing }) => printing === 'certain'),
            'printing likely': share(read, ({ printing }) => printing === 'likely'),
            'wrong, certain': share(read, ({ printing }) => printing === 'wrong, certain'),
            'wrong, likely': share(read, ({ printing }) => printing === 'wrong, likely'),
          },
        ]
      }),
    ),
  )
  for (const situation of SITUATIONS) {
    const own = rows.filter((row) => row.situation === situation)
    const wrong = own.filter(({ stranger }) => rateMatch(stranger, FAR) === 'sure').length
    console.log(
      `\n${situation}, ${own.length} photos, of these ${own.filter(({ isEmpty }) => isEmpty).length} without a card`,
    )
    console.log(`  Recognised as sure, but not in the picture: ${wrong}`)
    console.log(
      `  Distance to the closest artwork that is not in the picture: ${percentiles(own.map((row) => row.stranger))}`,
    )
    console.log(`  Finding and hashing the card, ms of CPU time: ${percentiles(own.map((row) => row.viewsTime))}`)
    console.log(`  Searching the index, ms of CPU time: ${percentiles(own.map((row) => row.matchTime))}`)
    console.log(
      `  Reading the collector line, ms elapsed: ${percentiles(own.map((row) => row.readTime).filter(Boolean))}`,
    )
  }
}

async function cutSearchImage(photo: Pixels, area: Rectangle): Promise<Brightness> {
  const data = await sharp(photo.data, { raw: { width: photo.width, height: photo.height, channels: 4 } })
    .extract({
      left: Math.round(area.x),
      top: Math.round(area.y),
      width: Math.round(area.width),
      height: Math.round(area.height),
    })
    .resize(SEARCH_WIDTH, SEARCH_HEIGHT, { fit: 'fill' })
    .raw()
    .toBuffer()
  return brightnessOf({ data, width: SEARCH_WIDTH, height: SEARCH_HEIGHT })
}

/** Unlike the clock, this does not depend on what else the computer is doing. */
function cpuTime(): number {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}

function difference(a: Hash, b: Hash): number {
  const index = createHashIndex<null>()
  index.add(null, b)
  return index.nearest([a], FAR, 1)[0]?.distance ?? FAR
}

function share<T>(items: T[], test: (item: T) => boolean): string {
  return items.length ? `${((items.filter(test).length / items.length) * 100).toFixed(1)} %` : '-'
}

function percentiles(values: number[]): string {
  const sorted = values.toSorted((a, b) => a - b)
  const at = (part: number) => Math.round((sorted[Math.floor(part * (sorted.length - 1))] ?? 0) * 10) / 10
  return `lowest ${at(0)}, median ${at(0.5)}, 95 % below ${at(0.95)}, highest ${at(1)}`
}
