import type { Worker } from 'tesseract.js'
import { OCR_FILES } from '../../../shared/scan/api.ts'
import type { Pixels } from '../../../shared/scan/hash.ts'

let worker: Promise<Worker> | null = null

/** Loads the text recognition, about 7 MB. Call it early, so the first card does not have to wait. */
export function prepareTextReader(): Promise<Worker> {
  worker ??= start().catch((error) => {
    worker = null
    throw error
  })
  return worker
}

export async function readText({ data, width, height }: Pixels): Promise<string> {
  const reader = await prepareTextReader()
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d')?.putImageData(new ImageData(Uint8ClampedArray.from(data), width, height), 0, 0)
  const result = await reader.recognize(await canvas.convertToBlob())
  return result.data.text
}

async function start(): Promise<Worker> {
  const { createWorker, OEM, PSM } = await import('tesseract.js')
  const files = new URL(OCR_FILES, window.location.origin).href
  const reader = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: `${files}worker.min.js`,
    corePath: files,
    langPath: files,
    workerBlobURL: false,
  })
  await reader.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, user_defined_dpi: '300' })
  return reader
}
