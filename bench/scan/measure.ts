import { isMainThread } from 'node:worker_threads'
import sharp from 'sharp'
import { createWorker, PSM } from 'tesseract.js'
import { rateMatch } from '../../server/scan/match.ts'
import { createHashIndex } from '../../server/scan/nearest.ts'
import { ocrDirectories } from '../../server/scan/ocrFiles.ts'
import { HASH_WORDS, type Hash, hashArtwork, type Pixels } from '../../shared/scan/hash.ts'
import { cutCollectorLine } from '../../web/features/scan/vision/collectorLine.ts'
import { SEARCH_HEIGHT, SEARCH_WIDTH, searchArea, toPhoto } from '../../web/features/scan/vision/locate.ts'
import { choosePrinting } from '../../web/features/scan/vision/printing.ts'
import { findViews } from '../../web/features/scan/vision/views.ts'
import { drawCard, drawPlainThumb, drawThumb, makeCard } from './card.ts'
import { defineTask, parallel } from './parallel.ts'
import { DIFFICULTIES, GUIDE, takePhoto } from './scene.ts'

/** Everything here is computer-made. The numbers show whether a change helps, not how well real cards are recognised. */
const PHOTOS = Number(process.argv[2] ?? 300)
const ARTWORKS = Number(process.argv[3] ?? 50_000)
/** Another start gives cards, tables and light that no threshold was ever adjusted to. */
const FIRST_SEED = Number(process.argv[4] ?? 1)
/** Every tenth photo shows only the table. */
const EMPTY_EVERY = 10
const LEVELS = ['easy', 'normal', 'hard'] as const
const FAR = 200

type Row = {
  level: (typeof LEVELS)[number]
  isEmpty: boolean
  own: number
  other: number
  printing: 'certain' | 'likely' | 'unread' | 'wrong, certain' | 'wrong, likely'
  viewsTime: number
  matchTime: number
  readTime: number
}

await defineTask('hash', () => (index) => hashArtwork(drawPlainThumb(makeCard(FIRST_SEED + index))))

await defineTask('photo', async (shared) => {
  const words = new Uint32Array(shared)
  const index = createHashIndex<number>()
  for (let artwork = 0; artwork < ARTWORKS; artwork++) {
    index.add(artwork, words.slice(artwork * HASH_WORDS, (artwork + 1) * HASH_WORDS))
  }
  const reader = await createWorker('eng', 1, { langPath: ocrDirectories.language, cacheMethod: 'none' })
  await reader.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, user_defined_dpi: '300' })

  return async (number): Promise<Row> => {
    const level = LEVELS[number % LEVELS.length] as Row['level']
    const isEmpty = number % EMPTY_EVERY === EMPTY_EVERY - 1
    const card = makeCard(FIRST_SEED + number)
    const picture = await drawCard(card)
    const { photo } = await takePhoto(isEmpty ? null : picture, DIFFICULTIES[level], FIRST_SEED - 1 + number)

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
    const thumb = hashArtwork(await drawThumb(picture))
    const distances = views.map(({ hash }) => difference(hash, thumb))
    const own = isEmpty ? FAR : Math.min(...distances)
    const other = nearest.find(({ key }) => key !== number)?.distance ?? FAR

    const row = { level, isEmpty, own, other, viewsTime: viewsDone - start, matchTime: matchDone - viewsDone }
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
  const rows = await parallel<Row>(import.meta.filename, 'photo', PHOTOS, words.buffer)
  const cards = rows.filter(({ isEmpty }) => !isEmpty)
  const empty = rows.filter(({ isEmpty }) => isEmpty)
  console.log(
    `\n${cards.length} synthetic photos of cards, ${ARTWORKS} artworks in the index, seeds from ${FIRST_SEED}`,
  )
  console.table(
    Object.fromEntries(
      LEVELS.map((level) => {
        const own = cards.filter((row) => row.level === level)
        const read = own.filter(({ readTime }) => readTime > 0)
        return [
          level,
          {
            photos: own.length,
            sure: share(own, (row) => rateMatch(row.own, row.other) === 'sure'),
            'right, but unsure': share(own, (row) => row.own < row.other && rateMatch(row.own, row.other) === 'unsure'),
            'wrong and sure': share(own, (row) => rateMatch(row.other, row.own) === 'sure'),
            'printing certain': share(read, ({ printing }) => printing === 'certain'),
            'printing likely': share(read, ({ printing }) => printing === 'likely'),
            'wrong, certain': share(read, ({ printing }) => printing === 'wrong, certain'),
            'wrong, likely': share(read, ({ printing }) => printing === 'wrong, likely'),
          },
        ]
      }),
    ),
  )
  const strangers = [...cards.map(({ other }) => other), ...empty.map(({ other }) => other)].sort((a, b) => a - b)
  console.log(
    `Card missing in the index, but recognised as sure: ${share(cards, ({ other }) => rateMatch(other, FAR) === 'sure')}`,
  )
  console.log(
    `Empty table, but recognised as sure: ${share(empty, ({ other }) => rateMatch(other, FAR) === 'sure')} of ${empty.length}`,
  )
  console.log(`Distance to the closest wrong artwork: ${percentiles(strangers)}`)
  console.log(`Distance to the right artwork: ${percentiles(cards.map(({ own }) => own))}`)
  console.log(`Finding and hashing the card, ms of CPU time: ${percentiles(rows.map(({ viewsTime }) => viewsTime))}`)
  console.log(`Searching the index, ms of CPU time: ${percentiles(rows.map(({ matchTime }) => matchTime))}`)
  console.log(
    `Reading the collector line, ms elapsed: ${percentiles(rows.map(({ readTime }) => readTime).filter(Boolean))}`,
  )
}

async function cutSearchImage(photo: Pixels, area: ReturnType<typeof searchArea>): Promise<Pixels> {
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
  return { data, width: SEARCH_WIDTH, height: SEARCH_HEIGHT }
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
  return `lowest ${at(0)}, 10 % ${at(0.1)}, median ${at(0.5)}, 90 % ${at(0.9)}, highest ${at(1)}`
}
