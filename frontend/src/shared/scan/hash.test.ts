import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import examples from '../../../../examples/fingerprints.json' with { type: 'json' }
import { brightnessOf, formatHash, hashArtwork, parseHash } from './hash.ts'

const hashOf = (data: Uint8Array, width: number, height: number) =>
  formatHash(hashArtwork(brightnessOf({ data, width, height })))

describe('hashArtwork', () => {
  it.each(examples.pictures)('knows a picture of $width × $height pixels', ({ width, height, rectangles, hash }) => {
    const data = new Uint8Array(width * height * 4)
    for (const [left = 0, top = 0, columns = 0, rows = 0, ...color] of rectangles) {
      for (let y = top; y < top + rows; y++) {
        for (let x = left; x < left + columns; x++) data.set(color, (y * width + x) * 4)
      }
    }
    expect(hashOf(data, width, height)).toBe(hash)
  })

  it.each(examples.files)('knows a picture from a file: $name', async ({ base64, hash }) => {
    const file = sharp(Buffer.from(base64, 'base64'))
    const { data, info } = await file.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    expect(hashOf(data, info.width, info.height)).toBe(hash)
  })
})

it('reads a hash as it was written', () => {
  for (const { hash } of examples.pictures) expect(formatHash(parseHash(hash))).toBe(hash)
})
