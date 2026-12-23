import { type Rectangle, searchArea } from './vision/locate.ts'

/** So wide the card should be in the camera image. The small print was read just as often with 700 as with 840. */
const CARD_PIXELS = 800
/** Filling more of the camera's short side would force the person closer to the card than most phones can focus. */
const MAX_CARD_SHARE = 0.65

type Video = Pick<HTMLVideoElement, 'videoWidth' | 'videoHeight' | 'offsetWidth' | 'offsetHeight'>

/** Enlarges the camera image, so a card that fills the guide is as far away as its small print allows. */
export function zoomFor({ videoWidth, videoHeight, offsetWidth, offsetHeight }: Video, guideWidth: number): number {
  const scale = Math.max(offsetWidth / videoWidth, offsetHeight / videoHeight)
  const cardPixels = Math.min(CARD_PIXELS, MAX_CARD_SHARE * Math.min(videoWidth, videoHeight))
  return Math.max(1, guideWidth / scale / cardPixels)
}

/** Also moves the middle of the camera image, where most cameras focus, towards the guide. */
export function fitVideo(video: HTMLVideoElement, guide: HTMLElement): void {
  if (!video.videoWidth || !video.parentElement) return
  const zoom = zoomFor(video, guide.offsetWidth)
  const view = video.parentElement.getBoundingClientRect()
  const frame = guide.getBoundingClientRect()
  const move = (from: number, to: number, size: number) => {
    const reserve = ((zoom - 1) / 2) * size
    return Math.max(-reserve, Math.min(reserve, to - from))
  }
  const x = move(view.x + view.width / 2, frame.x + frame.width / 2, view.width)
  const y = move(view.y + view.height / 2, frame.y + frame.height / 2, view.height)
  video.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`
}

/** The search for the card's edges is sometimes lucky only at another size, mostly with crooked cards. */
const SIZES = [1, 1.05, 0.95]

/** Takes the part of the camera image around the guide. The video fills its box like `object-fit: cover`. */
export async function takeImage(
  video: HTMLVideoElement,
  guide: HTMLElement,
  attempt: number,
): Promise<{ image: ImageBitmap; guide: Rectangle }> {
  fitVideo(video, guide)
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
