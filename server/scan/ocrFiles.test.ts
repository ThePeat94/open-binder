import { expect, it } from 'vitest'
import { buildApp } from '../app.ts'
import { openDb } from '../db.ts'

it.each([
  'worker.min.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js',
  'eng.traineddata.gz',
])('serves %s for the text recognition itself', async (file) => {
  const response = await buildApp({ db: openDb(':memory:') }).inject(`/api/scan/ocr/${file}`)
  expect(response.statusCode).toBe(200)
  expect(response.rawPayload.length).toBeGreaterThan(100_000)
})
