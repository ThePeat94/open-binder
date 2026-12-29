import type { RefObject } from 'react'
import { matchHashes } from '../../api/scan.ts'
import type { ScanResult } from '../../shared/scan/api.ts'
import type { Quad } from '../../shared/scan/geometry.ts'
import type { Pixels } from '../../shared/scan/hash.ts'
import { partOnScreen, takeImage } from './cameraImage.ts'
import { readText } from './readText.ts'
import type { LineStyle } from './vision/collectorLine.ts'
import type { Look, Vision, Wanted } from './vision/vision.ts'

/** What the scanner needs from camera, server and text recognition. */
export type Senses = {
  /** Null when only changes are wanted and nothing has changed. */
  look(wanted: Wanted): Promise<Look | null>
  match(hashes: string[]): Promise<ScanResult>
  /** Cuts the small print out of the image of the last look. */
  cut(corners: Quad, style: LineStyle): Promise<Pixels>
  /** Takes a while on a phone, so the search goes on meanwhile. */
  read(line: Pixels): Promise<string>
}

export const sensesOf = (video: RefObject<HTMLVideoElement | null>, vision: Vision): Senses => ({
  async look(wanted) {
    const { current: camera } = video
    if (!camera?.parentElement) return null
    const image = await takeImage(camera)
    const screen = camera.parentElement.getBoundingClientRect()
    return vision.look(image, partOnScreen(image, screen), wanted)
  },
  match: matchHashes,
  cut: vision.cutLine,
  read: (line) =>
    readText(line).catch((error) => {
      console.warn('The text recognition did not answer.', error)
      return ''
    }),
})
