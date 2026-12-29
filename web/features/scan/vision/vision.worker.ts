import type { Rectangle } from '../../../../shared/scan/geometry.ts'
import { brightnessOf, formatHash, type Pixels } from '../../../../shared/scan/hash.ts'
import { cutCollectorLine, type LineStyle } from './collectorLine.ts'
import { SEARCH_HEIGHT, SEARCH_WIDTH, searchArea, toPhoto } from './locate.ts'
import { createSteadyCheck } from './steady.ts'
import { findViews, type View } from './views.ts'
import type { VisionAnswer, VisionRequest } from './vision.ts'

const context = (width: number, height: number) =>
  new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D

const search = context(SEARCH_WIDTH, SEARCH_HEIGHT)
search.imageSmoothingQuality = 'high'
const isSteady = createSteadyCheck()
let last: { image: ImageBitmap; area: Rectangle; views: View[] } | null = null

self.onmessage = ({ data }: MessageEvent<VisionRequest>) => {
  try {
    const result =
      data.type === 'look' ? look(data.image, data.guide, data.onlyChanges) : cutLine(data.view, data.style)
    self.postMessage({ id: data.id, result } satisfies VisionAnswer)
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) } satisfies VisionAnswer)
  }
}

function look(image: ImageBitmap, guide: Rectangle, onlyChanges: boolean): string[] | null {
  const area = searchArea(guide)
  search.fillRect(0, 0, SEARCH_WIDTH, SEARCH_HEIGHT)
  search.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, SEARCH_WIDTH, SEARCH_HEIGHT)
  const pixels = search.getImageData(0, 0, SEARCH_WIDTH, SEARCH_HEIGHT)
  if (isSteady(pixels) && onlyChanges) {
    image.close()
    return null
  }
  last?.image.close()
  last = { image, area, views: findViews(brightnessOf(pixels)) }
  return last.views.map(({ hash }) => formatHash(hash))
}

function cutLine(view: number, style: LineStyle): Pixels {
  const corners = last?.views[view]?.corners
  if (!last || !corners) throw new Error(`There is no view ${view}.`)
  const card = toPhoto(corners, last.area)
  const left = Math.max(0, Math.floor(Math.min(...card.map(({ x }) => x))))
  const top = Math.max(0, Math.floor(Math.min(...card.map(({ y }) => y))))
  const width = Math.min(last.image.width, Math.ceil(Math.max(...card.map(({ x }) => x)))) - left
  const height = Math.min(last.image.height, Math.ceil(Math.max(...card.map(({ y }) => y)))) - top
  const photo = context(width, height)
  photo.drawImage(last.image, -left, -top)
  const [a, b, c, d] = card
  const moved = [a, b, c, d].map(({ x, y }) => ({ x: x - left, y: y - top })) as unknown as typeof card
  return cutCollectorLine(photo.getImageData(0, 0, width, height), moved, style)
}
