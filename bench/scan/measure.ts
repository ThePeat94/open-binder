import { isMainThread } from 'node:worker_threads'
import sharp from 'sharp'
import { createWorker, PSM } from 'tesseract.js'
import { MAX_DISTANCE, rateMatch } from '../../server/scan/match.ts'
import { createHashIndex } from '../../server/scan/nearest.ts'
import { ocrDirectories } from '../../server/scan/ocrFiles.ts'
import type { ScanResult } from '../../shared/scan/api.ts'
import { brightnessOf, HASH_WORDS, type Hash, hashArtwork, parseHash } from '../../shared/scan/hash.ts'
import { recognize } from '../../web/features/scan/scanner.ts'
import { cutCollectorLine } from '../../web/features/scan/vision/collectorLine.ts'
import { choosePrinting } from '../../web/features/scan/vision/printing.ts'
import { createSearch, type Photo } from '../../web/features/scan/vision/search.ts'
import type { KnownCard, Look } from '../../web/features/scan/vision/vision.ts'
import { drawCard, drawPlainThumb, makeCard } from './card.ts'
import { defineTask, parallel } from './parallel.ts'
import { openPhoto } from './photo.ts'
import { DIFFICULTIES, takePhoto } from './scene.ts'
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
/** Held into the middle, alone anywhere on a table full of other things, or together with other cards. */
const SITUATIONS = ['held', 'anywhere', 'several'] as const

type Row = {
  situation: (typeof SITUATIONS)[number]
  level: (typeof LEVELS)[number]
  isEmpty: boolean
  confidence: ScanResult['confidence']
  /** After as many images as it takes to search every place once. */
  finalConfidence: ScanResult['confidence']
  images: number
  /** Results for something that is not in the picture. */
  wrongSure: number
  wrongUnsure: number
  /** Distance of the closest one of those, and of the closest other artwork for the right cards. */
  stranger: number
  printing: 'certain' | 'likely' | 'unread' | 'wrong, certain' | 'wrong, likely'
  searchTime: number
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

    const search = createSearch()
    const opened = openPhoto(photo)
    let cutTime = 0
    const cut: Photo['cut'] = async (...part) => {
      const start = cpuTime()
      const image = await opened.cut(...part)
      cutTime += cpuTime() - start
      return image
    }
    const view = { x: 0, y: 0, width: photo.width, height: photo.height }
    const known: KnownCard[] = []
    const wrong = { sure: 0, unsure: 0, none: 0 }
    let stranger = FAR
    let matchTime = 0
    const match = async (hashes: string[]) => {
      const start = cpuTime()
      const nearest = index.nearest(hashes.map(parseHash), MAX_DISTANCE, 24)
      matchTime += cpuTime() - start
      const [first, second] = nearest
      const candidates = nearest.map(({ key, ...rest }) => ({ ...rest, oracleId: String(key) }))
      return { confidence: rateMatch(first?.distance ?? FAR, second?.distance ?? FAR), candidates } as ScanResult
    }
    const lookAgain = async (isNew: boolean) => {
      const start = cpuTime() - cutTime
      const look = (await search({ ...opened, cut }, isNew, view, { known })) as Look
      const searchTime = cpuTime() - cutTime - start
      const cards = await recognize(look.found, match)
      for (const { card, confidence, candidates, corners, hash } of cards) {
        const strangers = candidates.filter(({ oracleId }) => !keys.includes(Number(oracleId)))
        stranger = Math.min(stranger, ...strangers.map(({ distance }) => distance))
        if (!keys.includes(Number(card))) wrong[confidence]++
        if (confidence === 'sure') known.push({ corners, hash, maxChange: 45 })
      }
      return { own: cards.find(({ card }) => Number(card) === number), share: look.share, searchTime }
    }

    const { own, share: firstShare, searchTime } = await lookAgain(true)
    const confidence = isEmpty ? 'none' : (own?.confidence ?? 'none')
    const firstMatchTime = matchTime
    let finalConfidence = confidence
    let images = 1
    for (let searched = firstShare; searched < 0.999; images++) {
      const next = await lookAgain(false)
      if (next.own && finalConfidence !== 'sure') finalConfidence = next.own.confidence
      searched += next.share
    }

    const row = {
      ...{ situation, level, isEmpty, confidence, finalConfidence, images, stranger, searchTime },
      ...{ wrongSure: wrong.sure, wrongUnsure: wrong.unsure, matchTime: firstMatchTime },
    }
    if (!own) return { ...row, printing: 'unread', readTime: 0 }

    const line = cutCollectorLine(photo, own.corners, card.look === 'old' ? 'bottom' : 'corner')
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
            sure: share(own, ({ confidence }) => confidence === 'sure'),
            'sure, all places': share(own, ({ finalConfidence }) => finalConfidence === 'sure'),
            'right, but unsure': share(own, ({ confidence }) => confidence === 'unsure'),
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
    const total = (of: (row: Row) => number) => own.reduce((sum, row) => sum + of(row), 0)
    const sure = total(({ wrongSure }) => wrongSure)
    const unsure = total(({ wrongUnsure }) => wrongUnsure)
    console.log(
      `\n${situation}, ${own.length} photos, of these ${own.filter(({ isEmpty }) => isEmpty).length} without a card`,
    )
    console.log(`  Something that is not in the picture: ${sure} times sure, ${unsure} times unsure`)
    console.log(`  Closest artwork that is not in the picture: ${Math.min(...own.map((row) => row.stranger))} bits`)
    console.log(`  Images until every place was searched: ${percentiles(own.map(({ images }) => images))}`)
    console.log(
      `  Finding and hashing cards in an image, ms of CPU time: ${percentiles(own.map((row) => row.searchTime))}`,
    )
    console.log(`  Searching the index, ms of CPU time: ${percentiles(own.map((row) => row.matchTime))}`)
    console.log(
      `  Reading the collector line, ms elapsed: ${percentiles(own.map((row) => row.readTime).filter(Boolean))}`,
    )
  }
}

/** Unlike the clock, this does not depend on what else the computer is doing. */
function cpuTime(): number {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}

function share<T>(items: T[], test: (item: T) => boolean): string {
  return items.length ? `${((items.filter(test).length / items.length) * 100).toFixed(1)} %` : '-'
}

function percentiles(values: number[]): string {
  const sorted = values.toSorted((a, b) => a - b)
  const at = (part: number) => Math.round((sorted[Math.floor(part * (sorted.length - 1))] ?? 0) * 10) / 10
  return `lowest ${at(0)}, median ${at(0.5)}, 95 % below ${at(0.95)}, highest ${at(1)}`
}
