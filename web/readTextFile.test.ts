import { expect, it } from 'vitest'
import { readTextFile } from './readTextFile.ts'

it.each([
  ['UTF-8', new TextEncoder().encode('Lim-Dûl')],
  ['Windows', new Uint8Array([0x4c, 0x69, 0x6d, 0x2d, 0x44, 0xfb, 0x6c])],
  ['UTF-16', new Uint8Array([0xff, 0xfe, ...[...'Lim-Dûl'].flatMap((char) => [char.charCodeAt(0), 0])])],
])('reads %s', async (_label, bytes) => {
  expect(await readTextFile(new Blob([bytes]))).toBe('Lim-Dûl')
})

it('explains a file that is not text, like an Excel table', async () => {
  await expect(readTextFile(new Blob([new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 6, 0])]))).rejects.toThrow(
    'This is not a text file.',
  )
})

it('refuses files that are far too large for a list', async () => {
  await expect(readTextFile(new Blob([new Uint8Array(11 * 1024 * 1024)]))).rejects.toThrow('larger than 10 MB')
})
