import { bestOf, decide, type FoundCard, type Question, type Recognition, readTexts, recognize } from './scanner.ts'
import { sensesWith } from './senses.ts'
import { startVision, type Vision } from './vision/vision.ts'

const MAX_SIDE = 2400
/** So many times every place in the photo is searched. The search for edges is sometimes only lucky at another size. */
const ROUNDS = 3

export type PhotoFind = { card: FoundCard } | { question: Question }

/** Searches one photo for a card. Null means that there is none. */
export async function scanPhoto(file: Blob): Promise<PhotoFind | 'unreadable' | null> {
  const photo = await loadPhoto(file).catch(() => null)
  if (!photo) return 'unreadable'
  const vision = startVision()
  try {
    return await search(photo, vision)
  } finally {
    vision.close()
  }
}

async function search(photo: ImageBitmap, vision: Vision): Promise<PhotoFind | null> {
  const { match, read } = sensesWith(vision)
  const view = { x: 0, y: 0, width: photo.width, height: photo.height }
  let best: Recognition | null = null
  for (let searched = 0; searched < ROUNDS && best?.confidence !== 'sure'; ) {
    const look = await vision.look(searched === 0 ? photo : null, view, { known: [] })
    if (!look) break
    for (const sighting of await recognize(look.found, match)) {
      if (sighting.confidence === 'sure' || !best || bestOf(sighting).distance < bestOf(best).distance) best = sighting
      if (best.confidence === 'sure') break
    }
    searched += look.share
  }
  if (!best) return null

  const { confidence, candidates, corners } = best
  const first = bestOf(best)
  if (confidence === 'sure') return { card: decide(first, await readTexts(read, [first], corners)) }
  return { question: { id: Date.now(), candidates, texts: await readTexts(read, candidates, corners) } }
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
