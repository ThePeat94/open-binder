import type { Quad, Rectangle } from '../../../../shared/scan/geometry.ts'
import type { Pixels } from '../../../../shared/scan/hash.ts'
import { t } from '../messages.ts'
import type { LineStyle } from './collectorLine.ts'

export type View = {
  /** In pixels of the camera image. */
  corners: Quad
  /** Of the artwork that would be there. */
  hash: string
  /** How well the edges fit to those of a card, 1 at best. */
  score: number
}
/** A card that was recognised before. It is still there if at most `maxChange` bits of its hash are different. */
export type KnownCard = Pick<View, 'corners' | 'hash'> & { maxChange: number }
export type Wanted = {
  known: readonly KnownCard[]
  /** Where to look first. */
  again?: readonly Quad[]
  /** No answer when the image looks like the last one. */
  onlyChanges?: boolean
}

export type Look = {
  /** For every place that was searched, some slightly different views. The server knows which one is right. */
  found: View[][]
  /** For every known card the hash that it has now, or null if it is not there any more. */
  still: (string | null)[]
  /** The part of all places looking like a card that was searched. */
  share: number
  hasChanged: boolean
}

type LookRequest = { type: 'look'; image: ImageBitmap | null; view: Rectangle; wanted: Wanted }
type LineRequest = { type: 'line'; corners: Quad; style: LineStyle }
export type VisionRequest = { id: number } & (LookRequest | LineRequest)
export type VisionAnswer = { id: number } & ({ result: Look | null | Pixels } | { error: string })

export type Vision = {
  /** Searches for cards whose middle is in the `view`. Without an image, the last one is searched further. */
  look(image: ImageBitmap | null, view: Rectangle, wanted: Wanted): Promise<Look | null>
  /** The small print of a card in the last image. */
  cutLine(corners: Quad, style: LineStyle): Promise<Pixels>
  close(): void
}

/** Runs beside the page, so searching for cards never makes the camera image stutter. */
export function startVision(): Vision {
  const worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, { resolve: (result: never) => void; reject: (error: Error) => void }>()
  let requests = 0

  worker.onmessage = ({ data }: MessageEvent<VisionAnswer>) => {
    const { resolve, reject } = waiting.get(data.id) ?? {}
    waiting.delete(data.id)
    if ('error' in data) reject?.(new Error(data.error))
    else resolve?.(data.result as never)
  }
  worker.onerror = () => {
    for (const { reject } of waiting.values()) reject(new Error(t.recognitionFailed))
    waiting.clear()
  }

  const ask = <Result>(request: LookRequest | LineRequest, transfer: Transferable[] = []) =>
    new Promise<Result>((resolve, reject) => {
      const id = ++requests
      waiting.set(id, { resolve, reject })
      worker.postMessage({ id, ...request } satisfies VisionRequest, transfer)
    })

  return {
    look: (image, view, wanted) => ask({ type: 'look', image, view, wanted }, image ? [image] : []),
    cutLine: (corners, style) => ask({ type: 'line', corners, style }),
    close: () => worker.terminate(),
  }
}
