import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const own = createRequire(import.meta.url)
const tesseract = own.resolve('tesseract.js/package.json')

/** Folders in node_modules with everything the text recognition loads, so that nothing comes from a CDN. */
export const ocrDirectories = {
  worker: join(dirname(tesseract), 'dist'),
  core: dirname(createRequire(tesseract).resolve('tesseract.js-core/package.json')),
  language: join(dirname(own.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int'),
}
