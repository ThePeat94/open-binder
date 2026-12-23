import { describe, expect, it } from 'vitest'
import type { ScanCandidate, ScanPrinting, ScanResult } from '../../../shared/scan/api.ts'
import { createScanner, decide, type FoundCard, improveGuess, type Question } from './scanner.ts'
import { createTracker } from './vision/tracker.ts'

const printing = (id: string, overrides: Partial<ScanPrinting> = {}) =>
  ({
    id,
    setCode: id.split('-')[0],
    collectorNumber: id.split('-')[1],
    releasedAt: '2020-01-01',
    sameLook: true,
    ...overrides,
  }) as ScanPrinting

const candidate = (name: string, ...printings: ScanPrinting[]): ScanCandidate => ({
  oracleId: name,
  name,
  distance: 10,
  hash: 0,
  printings: printings.length ? printings : [printing(`${name}-1`)],
})
const sure = (card: ScanCandidate): ScanResult => ({ confidence: 'sure', candidates: [card] })
const unsure = (...cards: ScanCandidate[]): ScanResult => ({ confidence: 'unsure', candidates: cards })
const nothing: ScanResult = { confidence: 'none', candidates: [] }
const times = <T>(count: number, value: T): T[] => Array.from({ length: count }, () => value)

/** Shows one result per camera image, 150 ms apart. `texts` is what is read from the card, one after another. */
async function play(images: (ScanResult | 'unchanged')[], texts: string[] = []) {
  const cards: { card: FoundCard; answered: Question | null }[] = []
  const questions: Question[] = []
  const sights: (string | null)[] = []
  let position = 0
  let reads = 0
  const lastChange = () => images.slice(0, position + 1).findLast((image) => image !== 'unchanged') ?? nothing
  const scanner = createScanner(
    {
      look: async (onlyChanges) => (images[position] === 'unchanged' && onlyChanges ? null : ['hash']),
      match: async () => lastChange(),
      read: async () => {
        reads++
        return texts.shift() ?? ''
      },
    },
    {
      onCard: (card, answered) => cards.push({ card, answered }),
      onQuestion: (question) => questions.push(question),
      onSight: (name) => sights.push(name),
    },
  )
  for (; position < images.length; position++) await scanner.step(position * 150)
  scanner.finish()
  return { ids: cards.map(({ card }) => card.printing.id), cards, questions, sights, reads }
}

describe('sure cards', () => {
  it('are reported once each, one after another', async () => {
    const [bolt, ring] = [candidate('Bolt'), candidate('Ring')]
    const { ids, sights } = await play([
      ...times(12, sure(bolt)),
      nothing,
      ...times(12, sure(ring)),
      ...times(8, nothing),
    ])
    expect(ids).toEqual(['Bolt-1', 'Ring-1'])
    expect(sights).toEqual(['Bolt', 'Ring', null])
  })

  it('count again after they were taken away', async () => {
    const bolt = sure(candidate('Bolt'))
    expect((await play([...times(4, bolt), ...times(8, nothing), ...times(4, bolt)])).ids).toEqual(['Bolt-1', 'Bolt-1'])
  })

  it('are reported once when most images look like the one before', async () => {
    const still = times<ScanResult | 'unchanged'>(12, 'unchanged')
    const [bolt, ring] = [sure(candidate('Bolt')), sure(candidate('Ring'))]
    const { ids } = await play([bolt, ...still, nothing, ...still, ring, ...still, nothing, ...still, ring, ...still])
    expect(ids).toEqual(['Bolt-1', 'Ring-1', 'Ring-1'])
  })

  it('are not asked about when a later image is less clear', async () => {
    const bolt = candidate('Bolt')
    const { ids, questions } = await play([...times(3, sure(bolt)), ...times(10, unsure(bolt, candidate('Ring')))])
    expect(ids).toEqual(['Bolt-1'])
    expect(questions).toEqual([])
  })

  it('are reported at the end even if the small print was not read yet', async () => {
    const bolt = candidate('Bolt', printing('m10-146'), printing('m11-149'))
    expect((await play(times(2, sure(bolt)))).ids).toHaveLength(1)
  })
})

describe('the printing', () => {
  const bolt = candidate('Bolt', printing('m10-146'), printing('m11-149'), printing('2xm-141'))

  it('is read from the small print, with more attempts when it is blurred', async () => {
    const { cards, reads } = await play(times(8, sure(bolt)), ['???', '149/249 C\nM11 • DE'])
    expect(cards).toMatchObject([{ card: { printing: { id: 'm11-149' }, isCertain: true, language: 'de' } }])
    expect(reads).toBe(2)
  })

  it('is guessed after three attempts', async () => {
    const { cards, reads } = await play(times(8, sure(bolt)))
    expect(cards).toMatchObject([{ card: { isCertain: false, language: null } }])
    expect(reads).toBe(3)
  })

  it('is guessed from the first regular printing in the same frame', () => {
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

describe('a guessed printing', () => {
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

it('does not report the card again that still lies there after a break', async () => {
  const ids: string[] = []
  const lastCard = createTracker()
  for (const start of [0, 60_000]) {
    const scanner = createScanner(
      { look: async () => ['hash'], match: async () => sure(candidate('Bolt')), read: async () => '' },
      { onCard: ({ printing }) => ids.push(printing.id), onQuestion: () => {}, onSight: () => {} },
      lastCard,
    )
    for (let time = 0; time < 600; time += 100) await scanner.step(start + time)
    scanner.finish()
  }
  expect(ids).toEqual(['Bolt-1'])
})

it('looks at the same part again after a result and at another one without', async () => {
  const seen: number[] = []
  const results = [nothing, nothing, sure(candidate('Bolt')), sure(candidate('Bolt')), nothing, nothing]
  const events = { onCard: () => {}, onQuestion: () => {}, onSight: () => {} }
  const scanner = createScanner(
    {
      look: async (_onlyChanges, misses) => {
        seen.push(misses)
        return ['hash']
      },
      match: async () => results.shift() ?? nothing,
      read: async () => '',
    },
    events,
  )
  for (let time = 0; time < 600; time += 100) await scanner.step(time)
  expect(seen).toEqual([0, 1, 2, 2, 2, 3])
})

describe('unsure cards', () => {
  const doubt = unsure(candidate('Bolt'), candidate('Ring'))

  it('are asked about once and never reported', async () => {
    const { ids, questions } = await play(times(20, doubt), ['146/249'])
    expect(ids).toEqual([])
    expect(questions).toHaveLength(1)
    expect(questions[0]).toMatchObject({ candidates: [{ name: 'Bolt' }, { name: 'Ring' }], texts: ['146/249'] })
  })

  it('are not asked about while a card is moving into view', async () => {
    const { questions } = await play([...times(3, doubt), nothing, ...times(3, doubt), ...times(4, nothing)])
    expect(questions).toEqual([])
  })

  it('answer the question by themselves when a later image is clearer', async () => {
    const { cards, questions } = await play([...times(5, doubt), ...times(4, sure(candidate('Ring')))])
    expect(cards).toMatchObject([{ card: { printing: { id: 'Ring-1' } }, answered: { id: questions[0]?.id } }])
  })

  it('leave the question open when another card follows', async () => {
    const { cards } = await play([...times(5, doubt), ...times(4, sure(candidate('Elf')))])
    expect(cards).toMatchObject([{ card: { printing: { id: 'Elf-1' } }, answered: null }])
  })
})
