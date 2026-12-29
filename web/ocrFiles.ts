import { createReadStream } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import type { Plugin } from 'vite'
import { OCR_FILES } from '../shared/scan/api.ts'

const own = createRequire(import.meta.url)
const tesseract = own.resolve('tesseract.js/package.json')

/** Folders in node_modules with everything the text recognition loads, so that nothing comes from a CDN. */
export const ocrDirectories = {
  worker: join(dirname(tesseract), 'dist'),
  core: dirname(createRequire(tesseract).resolve('tesseract.js-core/package.json')),
  language: join(dirname(own.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int'),
}

/** Tesseract chooses the faster program with "relaxed SIMD" if it can. All browsers that run the app have SIMD. */
const files = [
  join(ocrDirectories.worker, 'worker.min.js'),
  join(ocrDirectories.core, 'tesseract-core-simd-lstm.wasm.js'),
  join(ocrDirectories.core, 'tesseract-core-relaxedsimd-lstm.wasm.js'),
  join(ocrDirectories.language, 'eng.traineddata.gz'),
]

/** Puts the files into the folder `ocr` of the build. The development server offers them itself. */
export const ocrFiles = (): Plugin => ({
  name: 'ocr-files',
  async generateBundle() {
    for (const file of files) {
      this.emitFile({ type: 'asset', fileName: `ocr/${basename(file)}`, source: await readFile(file) })
    }
  },
  configureServer(server) {
    server.middlewares.use(OCR_FILES, (request, response, next) => {
      const file = files.find((path) => request.url === `/${basename(path)}`)
      if (!file) return next()
      response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : 'application/gzip')
      createReadStream(file).pipe(response)
    })
  },
})
