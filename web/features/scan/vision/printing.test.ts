import { describe, expect, it } from 'vitest'
import { choosePrinting } from './printing.ts'

const printing = (setCode: string, collectorNumber: string) => ({
  id: `${setCode}-${collectorNumber}`,
  setCode,
  collectorNumber,
})
const bolts = [printing('m10', '146'), printing('m11', '149'), printing('2xm', '141'), printing('clu', '141')]

const choose = (printings: ReturnType<typeof printing>[], text: string) => {
  const choice = choosePrinting(printings, text)
  return choice && { ...choice, printing: choice.printing.id, twins: choice.twins.map(({ id }) => id) }
}

describe('choosePrinting', () => {
  it.each([
    ['141/332 U\n2XM • EN CHRISTOPHER M', '2xm-141', 'en'],
    ['U 0141\nCLU • DE Christopher', 'clu-141', 'de'],
    ['I4I/332 U\nZXM · JP', '2xm-141', 'ja'],
    ['U0141\nCLU + SP Christopher', 'clu-141', 'es'],
    ['1411332 U\n2XM « EN', '2xm-141', 'en'],
  ])('reads number, set and language from %j', (text, id, language) => {
    expect(choose(bolts, text)).toEqual({ printing: id, isCertain: true, language, twins: [] })
  })

  it('is not certain with the number alone, as on cards before 2015', () => {
    expect(choose(bolts, '™ & © 1993-2009 Wizards of the Coast LLC 146/249')).toEqual({
      printing: 'm10-146',
      isCertain: false,
      language: null,
      twins: [],
    })
  })

  it.each(['', '999/999\nABC • EN', 'M10 • EN', '141/332'])('does not guess from %j', (text) => {
    expect(choose(bolts, text)).toBeNull()
  })

  it('prefers the regular printing and names promos with the same line', () => {
    const rares = [printing('pmh2', '12s'), printing('mh2', '12'), printing('plst', 'MH2-12'), printing('mh2', '320')]
    expect(choose(rares, '012/303 R\nMH2 • EN')).toEqual({
      printing: 'mh2-12',
      isCertain: true,
      language: 'en',
      twins: ['pmh2-12s', 'plst-MH2-12'],
    })
  })
})
