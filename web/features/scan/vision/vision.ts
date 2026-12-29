import type { Rectangle } from '../../../../shared/scan/geometry.ts'
import type { Pixels } from '../../../../shared/scan/hash.ts'
import { t } from '../messages.ts'
import type { LineStyle } from './collectorLine.ts'

type Look = { type: 'look'; image: ImageBitmap; guide: Rectangle; onlyChanges: boolean }
type CutLine = { type: 'line'; view: number; style: LineStyle }
export type VisionRequest = { id: number } & (Look | CutLine)
export type VisionAnswer = { id: number } & ({ result: string[] | null | Pixels } | { error: string })

export type Vision = {
  /** Hashes of the card near the guide, or null when only changes are wanted and the image looks like the last one. */
  look(image: ImageBitmap, guide: Rectangle, onlyChanges?: boolean): Promise<string[] | null>
  /** The small print, cut out of the image of the last answer with hashes. */
  cutLine(view: number, style: LineStyle): Promise<Pixels>
  close(): void
}

/** Runs beside the page, so searching for the card never makes the camera image stutter. */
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

  const ask = <Result>(request: Look | CutLine, transfer: Transferable[] = []) =>
    new Promise<Result>((resolve, reject) => {
      const id = ++requests
      waiting.set(id, { resolve, reject })
      worker.postMessage({ id, ...request } satisfies VisionRequest, transfer)
    })

  return {
    look: (image, guide, onlyChanges = false) => ask({ type: 'look', image, guide, onlyChanges }, [image]),
    cutLine: (view, style) => ask({ type: 'line', view, style }),
    close: () => worker.terminate(),
  }
}
