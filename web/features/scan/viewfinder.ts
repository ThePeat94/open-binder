import type { Rectangle } from '../../../shared/scan/geometry.ts'
import { searchArea } from './vision/locate.ts'

/** Enough to read the small print. It was read just as often with 700 as with 840, and more would only cost time. */
const CARD_PIXELS = 800

/**
 * Where the camera image goes on the screen. At zoom 1 it just covers the view. The middle of the image, where most
 * cameras focus, goes to the middle of the guide as far as that leaves no gap at the edges.
 */
export function placeVideo(
  video: Pick<HTMLVideoElement, 'videoWidth' | 'videoHeight'>,
  view: Rectangle,
  guide: Rectangle,
  zoom: number,
): Rectangle {
  const scale = zoom * Math.max(view.width / video.videoWidth, view.height / video.videoHeight)
  const width = video.videoWidth * scale
  const height = video.videoHeight * scale
  const place = (guideMiddle: number, size: number, available: number) => {
    const spare = available - size
    return Math.max(Math.min(spare, 0), Math.min(Math.max(spare, 0), guideMiddle - size / 2))
  }
  return {
    x: place(guide.x + guide.width / 2 - view.x, width, view.width),
    y: place(guide.y + guide.height / 2 - view.y, height, view.height),
    width,
    height,
  }
}

export function fitVideo(video: HTMLVideoElement, guide: HTMLElement, zoom: number): void {
  if (!video.videoWidth || !video.parentElement) return
  const view = video.parentElement.getBoundingClientRect()
  const { x, y, width, height } = placeVideo(video, view, guide.getBoundingClientRect(), zoom)
  Object.assign(video.style, { width: `${width}px`, height: `${height}px`, transform: `translate(${x}px, ${y}px)` })
}

/** The search for the card's edges is sometimes lucky only at another size, mostly with crooked cards. */
const SIZES = [1, 1.05, 0.95]

/** Takes the part of the camera image around the guide, no larger than reading the card needs. */
export async function takeImage(
  video: HTMLVideoElement,
  guide: HTMLElement,
  zoom: number,
  attempt: number,
): Promise<{ image: ImageBitmap; guide: Rectangle }> {
  fitVideo(video, guide, zoom)
  const box = video.getBoundingClientRect()
  const frame = guide.getBoundingClientRect()
  const scale = box.width / video.videoWidth
  const size = (SIZES[attempt % SIZES.length] as number) / scale
  const width = frame.width * size
  const height = frame.height * size
  const inVideo = {
    x: (frame.x + frame.width / 2 - box.x) / scale - width / 2,
    y: (frame.y + frame.height / 2 - box.y) / scale - height / 2,
    width,
    height,
  }
  const area = searchArea(inVideo)
  const x = Math.floor(area.x)
  const y = Math.floor(area.y)
  const [areaWidth, areaHeight] = [Math.ceil(area.width) + 1, Math.ceil(area.height) + 1]
  const shrink = Math.min(1, CARD_PIXELS / width)
  const image = await createImageBitmap(video, x, y, areaWidth, areaHeight, {
    resizeWidth: Math.round(areaWidth * shrink),
    resizeHeight: Math.round(areaHeight * shrink),
    resizeQuality: 'medium',
  })
  return {
    image,
    guide: {
      x: (inVideo.x - x) * shrink,
      y: (inVideo.y - y) * shrink,
      width: width * shrink,
      height: height * shrink,
    },
  }
}
