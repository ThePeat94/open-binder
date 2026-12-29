import type { Rectangle } from '../../../shared/scan/geometry.ts'

type Size = { width: number; height: number }

/** The part of the camera image that is on the screen, where its middle is always in the middle. */
export function partOnScreen(video: Size, screen: Size, zoom: number): Rectangle {
  const scale = zoom * Math.max(screen.width / video.width, screen.height / video.height)
  const width = Math.min(video.width, screen.width / scale)
  const height = Math.min(video.height, screen.height / scale)
  return { x: (video.width - width) / 2, y: (video.height - height) / 2, width, height }
}

/** The camera image in full resolution. Asking for a size makes browsers copy it right away, so it can be read quickly. */
export function takeImage(video: HTMLVideoElement): Promise<ImageBitmap> {
  return createImageBitmap(video, { resizeWidth: video.videoWidth, resizeHeight: video.videoHeight })
}
