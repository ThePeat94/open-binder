import { describe, expect, it } from 'vitest'
import { decide, type FoundCard, improveGuess } from './decide.ts'
import { candidate, printing } from './testing/candidates.ts'

describe('the printing', () => {
  it('is, without a number, the first regular printing in the same frame', () => {
    const printings = [
      printing('sld-900', { sameLook: false }),
      printing('plst-MH2-12'),
      printing('new-7'),
      printing('old-5'),
    ]
    expect(decide(candidate('Bolt', ...printings), []).printing.id).toBe('new-7')
  })

  it('comes with all others, those that carry the same small print first', () => {
    const printings = [printing('m11-149'), printing('m10-146'), printing('pm10-146p')]
    const found = decide(candidate('Bolt', ...printings), ['146/249 C\nM10 • EN'])
    expect(found.printings.map(({ id }) => id)).toEqual(['m10-146', 'pm10-146p', 'm11-149'])
  })

  it('is certain when there is only one, even if nothing can be read', () => {
    expect(decide(candidate('Bolt'), [''])).toMatchObject({ isCertain: true, language: null })
  })
})

describe('a printing without a readable number', () => {
  const printings = [
    printing('new-7', { finishes: ['nonfoil'] }),
    printing('mid-3', { finishes: ['nonfoil', 'foil'] }),
    printing('old-5', { finishes: ['nonfoil'] }),
  ]
  const guess = decide(candidate('Bolt', ...printings), [])
  const idsOf = (found: FoundCard) => found.printings.map(({ id }) => id)

  it('follows the same card earlier in the session', () => {
    const better = improveGuess(guess, ['Ring-1', 'old-5', 'mid-3'], 'foil')
    expect(better).toMatchObject({ printing: { id: 'old-5' }, isCertain: false })
    expect(idsOf(better)).toEqual(['old-5', 'new-7', 'mid-3'])
  })

  it('otherwise exists in the wanted finish', () => {
    expect(improveGuess(guess, [], 'foil').printing.id).toBe('mid-3')
    expect(improveGuess(guess, [], 'nonfoil').printing.id).toBe('new-7')
    expect(improveGuess(guess, [], 'etched').printing.id).toBe('new-7')
  })

  it('is left alone when at least the number was read', () => {
    const read = decide(candidate('Bolt', ...printings), ['5/249'])
    expect(improveGuess(read, ['mid-3'], 'foil').printing.id).toBe('old-5')
  })
})
