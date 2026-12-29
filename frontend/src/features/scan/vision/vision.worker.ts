import { moveCorners, type Quad, type Rectangle } from '../../../shared/scan/geometry.ts'
import { brightnessOf, type Pixels } from '../../../shared/scan/hash.ts'
import { cutCollectorLine, type LineStyle } from './collectorLine.ts'
import { placeOf } from './place.ts'
import { createSearch } from './search.ts'
import type { Look, VisionAnswer, VisionRequest, Wanted } from './vision.ts'

/** Enough to read the small print. It was read just as often with 700 as with 840, and more would only cost time. */
const CARD_PIXELS = 800

const context = new OffscreenCanvas(1, 1).getContext('2d', {
  willReadFrequently: true,
}) as OffscreenCanvasRenderingContext2D
const search = createSearch()
let last: ImageBitmap | null = null

self.onmessage = async ({ data }: MessageEvent<VisionRequest>) => {
  try {
    const result =
      data.type === 'look' ? await look(data.image, data.view, data.wanted) : cutLine(data.corners, data.style)
    self.postMessage({ id: data.id, result } satisfies VisionAnswer)
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) } satisfies VisionAnswer)
  }
}

function look(next: ImageBitmap | null, view: Rectangle, wanted: Wanted): Promise<Look | null> {
  if (next) last?.close()
  last = next ?? last
  const image = theLast()
  const cut = async (area: Rectangle, width: number, height: number) => brightnessOf(draw(image, area, width, height))
  return search({ width: image.width, height: image.height, cut }, next !== null, view, wanted)
}

function cutLine(corners: Quad, style: LineStyle): Pixels {
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)]
  const [left, top] = [Math.floor(Math.min(...xs)), Math.floor(Math.min(...ys))]
  const area = { x: left, y: top, width: Math.ceil(Math.max(...xs)) - left, height: Math.ceil(Math.max(...ys)) - top }
  const scale = Math.min(1, CARD_PIXELS / placeOf(corners).width)
  const card = draw(theLast(), area, Math.round(area.width * scale), Math.round(area.height * scale))
  const moved = moveCorners(corners, ({ x, y }) => ({ x: (x - left) * scale, y: (y - top) * scale }))
  return cutCollectorLine(card, moved, style)
}

function theLast(): ImageBitmap {
  if (!last) throw new Error('There is no image yet.')
  return last
}

/** What lies beyond the image becomes black. */
function draw(image: ImageBitmap, area: Rectangle, width: number, height: number): Pixels {
  context.canvas.width = width
  context.canvas.height = height
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, width, height)
  return context.getImageData(0, 0, width, height)
}
