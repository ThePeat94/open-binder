import { type Rectangle, searchArea } from './vision/locate.ts'

/** Short side of the camera image that is needed to read the small print. */
const NEEDED_PIXELS = 1200
const MAX_ZOOM = 2

/** With more detail than needed the image is enlarged, so the card is held farther away and gets sharper. */
export function zoomFor({ videoWidth, videoHeight }: HTMLVideoElement): number {
  return Math.min(MAX_ZOOM, Math.max(1, Math.min(videoWidth, videoHeight) / NEEDED_PIXELS))
}

/** The search for the card's edges is sometimes lucky only at another size, mostly with crooked cards. */
const SIZES = [1, 1.05, 0.95]

/** Takes the part of the camera image around the guide. The video fills its box like `object-fit: cover`. */
export async function takeImage(
  video: HTMLVideoElement,
  guide: HTMLElement,
  attempt: number,
): Promise<{ image: ImageBitmap; guide: Rectangle }> {
  const box = video.getBoundingClientRect()
  const frame = guide.getBoundingClientRect()
  const scale = Math.max(box.width / video.videoWidth, box.height / video.videoHeight)
  const size = (SIZES[attempt % SIZES.length] as number) / scale
  const width = frame.width * size
  const height = frame.height * size
  const middle = (start: number, size: number, boxStart: number, boxSize: number) =>
    (start + size / 2 - boxStart - boxSize / 2) / scale
  const inVideo = {
    x: (video.videoWidth - width) / 2 + middle(frame.x, frame.width, box.x, box.width),
    y: (video.videoHeight - height) / 2 + middle(frame.y, frame.height, box.y, box.height),
    width,
    height,
  }
  const area = searchArea(inVideo)
  const x = Math.floor(area.x)
  const y = Math.floor(area.y)
  const image = await createImageBitmap(video, x, y, Math.ceil(area.width) + 1, Math.ceil(area.height) + 1)
  return { image, guide: { ...inVideo, x: inVideo.x - x, y: inVideo.y - y } }
}
