import type { ScanResult } from '../../../shared/scan/api.ts'
import { CARD_RATIO } from '../../../shared/scan/geometry.ts'
import { decide, type FoundCard, type Question, readTexts } from './scanner.ts'
import { sensesWith } from './senses.ts'
import type { Rectangle } from './vision/locate.ts'
import { startVision, type Vision } from './vision/vision.ts'

const MAX_SIDE = 2400
/** Card sizes to try, as a share of the largest card that fits into the photo. */
const SIZES = [0.95, 0.78, 0.63, 0.5, 0.38]
/** Then the same beside the middle, as a share of the photo. */
const POSITIONS = [
  [0, 0],
  [0, -0.14],
  [0, 0.14],
  [-0.14, 0],
  [0.14, 0],
] as const

export type PhotoResult = { card: FoundCard } | { question: Question } | null

/** Searches one photo for a card. Unlike with the camera nobody has put the card into a frame. */
export async function scanPhoto(file: Blob): Promise<PhotoResult> {
  const vision = startVision()
  try {
    return await search(await loadPhoto(file), vision)
  } finally {
    vision.close()
  }
}

async function search(photo: ImageBitmap, vision: Vision): Promise<PhotoResult> {
  const { match, read } = sensesWith(vision)
  const lookAt = async (guide: Rectangle) => (await vision.look(await createImageBitmap(photo), guide)) ?? []
  let best: { guide: Rectangle; result: ScanResult } | null = null
  try {
    for (const guide of guidesFor(photo.width, photo.height)) {
      const hashes = await lookAt(guide)
      const result = hashes.length ? await match(hashes) : null
      const distance = result?.candidates[0]?.distance
      if (!result || distance === undefined) continue
      if (distance < (best?.result.candidates[0]?.distance ?? Infinity)) best = { guide, result }
      if (result.confidence === 'sure') break
    }
    if (!best) return null
    await lookAt(best.guide)
  } finally {
    photo.close()
  }

  const { confidence, candidates } = best.result
  const [first] = candidates
  if (!first) return null
  if (confidence === 'sure') return { card: decide(first, await readTexts(read, [first], first.hash)) }
  const texts = await readTexts(read, candidates, first.hash)
  return { question: { id: Date.now(), candidates, texts } }
}

export function guidesFor(width: number, height: number): Rectangle[] {
  const largest = Math.min(width, height * CARD_RATIO)
  return POSITIONS.flatMap(([right, down]) =>
    SIZES.map((size) => {
      const guide = { width: largest * size, height: (largest * size) / CARD_RATIO }
      return {
        ...guide,
        x: (width - guide.width) / 2 + right * width,
        y: (height - guide.height) / 2 + down * height,
      }
    }),
  )
}

async function loadPhoto(file: Blob): Promise<ImageBitmap> {
  const photo = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = MAX_SIDE / Math.max(photo.width, photo.height)
  if (scale >= 1) return photo
  const canvas = new OffscreenCanvas(Math.round(photo.width * scale), Math.round(photo.height * scale))
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D
  context.imageSmoothingQuality = 'high'
  context.drawImage(photo, 0, 0, canvas.width, canvas.height)
  photo.close()
  return canvas.transferToImageBitmap()
}
