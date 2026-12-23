import { describe, expect, it } from 'vitest'
import { zoomFor } from './viewfinder.ts'

/** How wide the card is in the camera image when it fills the guide, and how much of the short side that is. */
function cardIn([videoWidth, videoHeight]: number[], [offsetWidth, offsetHeight]: number[], guideWidth: number) {
  const video = { videoWidth, videoHeight, offsetWidth, offsetHeight } as HTMLVideoElement
  const scale = Math.max(video.offsetWidth / video.videoWidth, video.offsetHeight / video.videoHeight)
  const pixels = guideWidth / scale / zoomFor(video, guideWidth)
  return { pixels: Math.round(pixels), share: pixels / Math.min(video.videoWidth, video.videoHeight) }
}

describe('zoom', () => {
  it('keeps the card at a distance on a sharp camera, on small and on tall phones', () => {
    for (const [screen, guide] of [
      [[360, 640], 315],
      [[412, 915], 375],
    ] as const) {
      expect(cardIn([2160, 3840], [...screen], guide)).toEqual({ pixels: 800, share: expect.closeTo(0.37) })
    }
  })

  it('does not force the card closer on a camera with less detail, but keeps the small print readable', () => {
    expect(cardIn([1080, 1920], [360, 640], 315)).toEqual({ pixels: 702, share: expect.closeTo(0.65) })
  })

  it('never shrinks the image', () => {
    const webcam = { videoWidth: 1280, videoHeight: 720, offsetWidth: 1204, offsetHeight: 720 }
    expect(zoomFor(webcam, 370)).toBe(1)
  })
})
