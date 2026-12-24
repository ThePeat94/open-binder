import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv.ts'

describe('parseCsv', () => {
  it('reads quotes, line breaks in cells, semicolons and a byte order mark', () => {
    expect(
      parseCsv('\uFEFFName;Count\r\n"Fire ""Ice""; Co";2\n\n"a\nb";1').map(({ line, cells }) => [line, cells]),
    ).toEqual([
      [1, ['Name', 'Count']],
      [2, ['Fire "Ice"; Co', '2']],
      [4, ['a\nb', '1']],
    ])
  })
  it('counts the line that names the separator, as Dragon Shield writes it', () => {
    expect(parseCsv('"sep=,"\nName\nSol Ring').map(({ line, cells }) => [line, cells])).toEqual([
      [2, ['Name']],
      [3, ['Sol Ring']],
    ])
  })
})
