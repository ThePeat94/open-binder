import type { ScanCandidate } from '../../shared/scan/api.ts'
import type { Quad } from '../../shared/scan/geometry.ts'
import type { Senses } from './senses.ts'
import { type LineStyle, lineStylesOf } from './vision/collectorLine.ts'

/** Reads the small print of one card after another, because a phone needs a while for each. */
export function createReadingQueue({ cut, read }: Pick<Senses, 'cut' | 'read'>) {
  let waiting = 0
  let last: Promise<unknown> = Promise.resolve()

  return {
    /** Cuts the small print out at once, because the card may be gone soon. `onRead` is called when its turn has come. */
    async add(candidates: ScanCandidate[], corners: Quad, onRead: (texts: string[]) => void): Promise<void> {
      const texts: Promise<string>[] = []
      for (const style of stylesOf(candidates)) {
        const line = await cut(corners, style)
        const text = last.then(() => read(line))
        waiting++
        last = text.finally(() => waiting--)
        texts.push(text)
      }
      void Promise.all(texts).then(onRead)
    },
    isEmpty: () => waiting === 0,
  }
}

/** Where to look for the small print, which depends on the age of the printings that look like the card. */
function stylesOf(candidates: ScanCandidate[]): LineStyle[] {
  const printings = candidates.flatMap((candidate) => candidate.printings)
  const alike = printings.filter(({ sameLook }) => sameLook)
  return lineStylesOf((alike.length ? alike : printings).map(({ releasedAt }) => releasedAt))
}
