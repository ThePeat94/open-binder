import { matchHashes } from '../../api/scan.ts'
import { readText } from './readText.ts'
import type { Senses } from './scanner.ts'
import type { Vision } from './vision/vision.ts'

/** Server and text recognition for the images that `vision` looks at. */
export const sensesWith = (vision: Vision): Omit<Senses, 'look'> => ({
  match: matchHashes,
  async read(corners, style) {
    const line = await vision.cutLine(corners, style)
    return readText(line).catch((error) => {
      console.warn('The text recognition did not answer.', error)
      return ''
    })
  },
})
