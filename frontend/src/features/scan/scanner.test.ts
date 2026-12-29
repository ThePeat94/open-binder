import { describe, expect, it } from 'vitest'
import type { ScanCandidate, ScanPrinting, ScanResult } from '../../shared/scan/api.ts'
import { type Point, type Quad, rectangle } from '../../shared/scan/geometry.ts'
import type { Pixels } from '../../shared/scan/hash.ts'
import { decide, type FoundCard, improveGuess } from './decide.ts'
import { createCardTracker, createScanner, type Question } from './scanner.ts'
import { recognize } from './sightings.ts'
import type { Look, Wanted } from './vision/vision.ts'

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
/** Recognised for sure, but only in two images. */
const lessClear = (card: ScanCandidate): ScanResult => sure({ ...card, distance: 40 })
const sure = (card: ScanCandidate): ScanResult => ({ confidence: 'sure', candidates: [card] })
const unsure = (...cards: ScanCandidate[]): ScanResult => ({ confidence: 'unsure', candidates: cards })
const nothing: ScanResult = { confidence: 'none', candidates: [] }
const times = <T>(count: number, value: T): T[] => Array.from({ length: count }, () => value)

const PLACES = [0, 1, 2].map((place) => rectangle(place * 200, 0, 126, 176))
const cornersAt = (place: number) => PLACES[place] as Quad
/** Something was found in the given places, and what it is stands in the result with the same number. */
const lookAt = (places: number[], changes: Partial<Look> = {}): Look => ({
  found: places.map((place) => [{ corners: cornersAt(place), hash: String(place), score: 1 }]),
  still: [],
  share: 1,
  hasChanged: true,
  ...changes,
})
type Image = ScanResult | 'unchanged' | ScanResult[]
const LINE: Pixels = { data: new Uint8ClampedArray(), width: 0, height: 0 }
/** Lets everything finish that was only waiting for its turn. */
const settle = () => new Promise((resolve) => setTimeout(resolve))

/**
 * Shows one image after another, 150 ms apart, with one result for each place in it. `texts` is what is read from the
 * cards, one after another. `taps` are the points that the person taps before the image with the same number.
 */
async function play(images: Image[], texts: string[] = [], taps: Record<number, Point | null> = {}) {
  const cards: { id: number; card: FoundCard; answered: Question | null }[] = []
  const read: number[] = []
  const forgotten: number[] = []
  const questions: Question[] = []
  const sights: number[][] = []
  const reads: number[] = []
  const wishes: Wanted[] = []
  let position = 0
  const placeOf = (corners: Quad) => PLACES.indexOf(corners)
  const results = () => [images.slice(0, position + 1).findLast((image) => image !== 'unchanged') ?? nothing].flat()
  const scanner = createScanner(
    {
      look: async (wanted) => {
        wishes.push(wanted)
        const hasChanged = images[position] !== 'unchanged'
        if (wanted.onlyChanges && !hasChanged) return null
        return lookAt([...(results() as ScanResult[]).keys()], { hasChanged })
      },
      match: async ([hash]) => results()[Number(hash)] as ScanResult,
      cut: async (corners) => {
        reads.push(placeOf(corners))
        return LINE
      },
      read: async () => texts.shift() ?? '',
    },
    {
      onCard: (id, card, answered) => cards.push({ id, card, answered }),
      onRead: (id, card) => {
        read.push(id)
        Object.assign(cards.find((other) => other.id === id) as object, { card })
      },
      onForget: (id) => forgotten.push(id),
      onQuestion: (question) => questions.push(question),
      onSight: (found) => sights.push(found.map(placeOf)),
    },
  )
  for (; position < images.length; position++) {
    if (position in taps) scanner.scanAgain(taps[position] ?? null)
    await scanner.step(position * 150)
    await settle()
  }
  scanner.stop()
  await settle()
  expect(read.toSorted()).toEqual(cards.map(({ id }) => id))
  return { ids: cards.map(({ card }) => card.printing.id), cards, forgotten, questions, sights, reads, wishes }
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
    expect(sights).toEqual([[0], []])
  })

  it('count from the first image when they are very clear, otherwise from the second', async () => {
    const bolt = candidate('Bolt')
    expect((await play([sure(bolt), nothing])).ids).toEqual(['Bolt-1'])
    expect((await play([lessClear(bolt), nothing])).ids).toEqual([])
    expect((await play([lessClear(bolt), lessClear(bolt)])).ids).toEqual(['Bolt-1'])
  })

  it('count when the second image is less sure about the same card, but not about another one', async () => {
    const [bolt, ring] = [candidate('Bolt'), candidate('Ring')]
    const doubt = unsure({ ...bolt, distance: 55 })
    expect((await play([lessClear(bolt), doubt])).ids).toEqual(['Bolt-1'])
    expect((await play([lessClear(bolt), unsure(ring)])).ids).toEqual([])
    expect((await play([doubt, doubt])).ids).toEqual([])
  })

  it('count again after they were taken away', async () => {
    const bolt = sure(candidate('Bolt'))
    expect((await play([...times(4, bolt), ...times(8, nothing), ...times(4, bolt)])).ids).toEqual(['Bolt-1', 'Bolt-1'])
  })

  it('are reported once when most images look like the one before', async () => {
    const still = times<Image>(12, 'unchanged')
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

  it('are reported before their small print is read, and the next one does not wait for it either', async () => {
    const [bolt, ring] = ['Bolt', 'Ring'].map((name) => candidate(name, printing('m10-146'), printing('m11-149')))
    const events: string[] = []
    const answers: ((text: string) => void)[] = []
    let shown = bolt as ScanCandidate
    const scanner = createScanner(
      {
        look: async () => lookAt([0]),
        match: async () => sure(shown),
        cut: async () => LINE,
        read: () => new Promise((resolve) => answers.push(resolve)),
      },
      {
        onCard: (_, card) => events.push(`found ${card.isCertain}`),
        onRead: (_, { printing, isCertain }) => events.push(`read ${printing.id} ${isCertain}`),
        onForget: () => {},
        onQuestion: () => {},
        onSight: () => {},
      },
    )
    for (const time of [0, 150]) await scanner.step(time)
    expect(events).toEqual(['found false'])
    shown = ring as ScanCandidate
    for (const time of [300, 450]) await scanner.step(time)
    expect(events).toEqual(['found false', 'found false'])
    scanner.stop()
    await settle()
    answers[0]?.('149/249 C\nM11 • EN')
    await settle()
    answers[1]?.('146/249 C\nM10 • EN')
    await settle()
    expect(events.slice(2)).toEqual(['read m11-149 true', 'read m10-146 true'])
  })
})

describe('the printing', () => {
  const bolt = candidate('Bolt', printing('m10-146'), printing('m11-149'), printing('2xm-141'))

  it('is read from the small print, with more attempts when it is blurred', async () => {
    const { cards, reads } = await play(times(8, sure(bolt)), ['???', '149/249 C\nM11 • DE'])
    expect(cards).toMatchObject([{ card: { printing: { id: 'm11-149' }, isCertain: true, language: 'de' } }])
    expect(reads).toHaveLength(2)
  })

  it('is the most likely one when six attempts did not show the number', async () => {
    const { cards, reads } = await play(times(12, sure(bolt)))
    expect(cards).toMatchObject([{ card: { isCertain: false, language: null } }])
    expect(reads).toHaveLength(6)
  })

  it('needs no more attempts when the same number was read twice', async () => {
    const { cards, reads } = await play(times(12, sure(bolt)), ['149', '141', '149'])
    expect(cards).toMatchObject([{ card: { printing: { id: 'm11-149' }, isCertain: true } }])
    expect(reads).toHaveLength(3)
  })

  it('is not waited for once the card is gone', async () => {
    const { cards, reads } = await play([...times(3, sure(bolt)), ...times(12, nothing)], ['', '', '', '149/249'])
    expect(cards).toMatchObject([{ card: { isCertain: false } }])
    expect(reads.length).toBeLessThan(4)
  })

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

it('does not report the card again that still lies there after a break', async () => {
  const ids: string[] = []
  const tracker = createCardTracker()
  for (const start of [0, 60_000]) {
    const scanner = createScanner(
      {
        look: async () => lookAt([0]),
        match: async () => sure(candidate('Bolt')),
        cut: async () => LINE,
        read: async () => '',
      },
      {
        onCard: (_, { printing }) => ids.push(printing.id),
        onRead: () => {},
        onForget: () => {},
        onQuestion: () => {},
        onSight: () => {},
      },
      tracker,
    )
    for (let time = 0; time < 600; time += 100) await scanner.step(start + time)
    scanner.stop()
  }
  expect(ids).toEqual(['Bolt-1'])
})

it('takes the closest result when two places overlap like no two cards can', async () => {
  const whole = { corners: rectangle(0, 0, 126, 176), hash: 'whole', score: 1 }
  const part = { corners: rectangle(30, 20, 126, 176), hash: 'part', score: 1 }
  const inside = { corners: rectangle(20, 0, 63, 88), hash: 'inside', score: 1 }
  const below = { corners: rectangle(0, 95, 126, 176), hash: 'below', score: 1 }
  const match = async ([hash]: string[]) => sure({ ...candidate(hash as string), distance: hash === 'whole' ? 9 : 40 })
  const cards = await recognize([[part], [whole], [inside], [below]], match)
  expect(cards.map(({ card }) => card)).toEqual(['whole', 'below'])
})

it('is only sure about something with the edges of a card, or with nearly the same picture', async () => {
  const confidences = [
    [1, 40],
    [0.7, 40],
    [0.7, 20],
  ].map(async ([score, distance]) => {
    const view = { corners: cornersAt(0), hash: '', score: score as number }
    const [found] = await recognize([[view]], async () => sure({ ...candidate('Bolt'), distance: distance as number }))
    return found?.confidence
  })
  expect(await Promise.all(confidences)).toEqual(['sure', 'unsure', 'sure'])
})

describe('several cards in the image', () => {
  const [bolt, ring] = [candidate('Bolt'), candidate('Ring')]

  it('are all reported, each one once', async () => {
    const { ids, sights } = await play(times(30, [sure(bolt), sure(ring)]))
    expect(ids).toEqual(['Bolt-1', 'Ring-1'])
    expect(sights).toEqual([[0, 1]])
  })

  it('are read where they lie', async () => {
    const printings = [printing('m10-146'), printing('m11-149')]
    const both = [sure(candidate('Bolt', ...printings)), sure(candidate('Ring', ...printings))]
    const { cards, reads } = await play(times(8, both), ['146/249 C\nM10 • EN', '149/249 C\nM11 • EN'])
    expect(cards.map(({ card }) => card.printing.id)).toEqual(['m10-146', 'm11-149'])
    expect(reads).toEqual([0, 1])
  })

  it('are reported next to one that needs a question', async () => {
    const { ids, questions } = await play(times(20, [sure(bolt), unsure(ring, candidate('Elf'))]))
    expect(ids).toEqual(['Bolt-1'])
    expect(questions).toMatchObject([{ candidates: [{ name: 'Ring' }, { name: 'Elf' }] }])
  })
})

describe('a tap', () => {
  const [bolt, ring] = [candidate('Bolt'), candidate('Ring')]
  const middleOf = (place: number): Point => ({ x: place * 200 + 63, y: 88 })
  const idsOf = (cards: { id: number }[]) => cards.map(({ id }) => id)

  it('takes back the card that is there and scans it again', async () => {
    const { ids, cards, forgotten } = await play([...times(6, sure(ring)), ...times(6, sure(bolt))], [], {
      6: middleOf(0),
    })
    expect(ids).toEqual(['Ring-1', 'Bolt-1'])
    expect(forgotten).toEqual([cards[0]?.id])
  })

  it('counts the same card again when it still looks like that, even if the image does not change', async () => {
    const images = [sure(bolt), ...times<Image>(20, 'unchanged')]
    const { ids, cards, forgotten } = await play(images, [], { 15: null })
    expect(ids).toEqual(['Bolt-1', 'Bolt-1'])
    expect(forgotten).toEqual(idsOf(cards).slice(0, 1))
  })

  it('means one of several cards, and beside them the latest one', async () => {
    const images = [...times(4, [sure(bolt)]), ...times(12, [sure(bolt), sure(ring)])]
    const first = await play(images, [], { 10: middleOf(0) })
    expect(first.ids).toEqual(['Bolt-1', 'Ring-1', 'Bolt-1'])
    expect(first.forgotten).toEqual(idsOf(first.cards).slice(0, 1))
    const beside = await play(images, [], { 10: { x: 900, y: 900 } })
    expect(beside.ids).toEqual(['Bolt-1', 'Ring-1', 'Ring-1'])
    expect(beside.forgotten).toEqual(idsOf(beside.cards).slice(1, 2))
  })

  it('leaves cards alone that are gone by then', async () => {
    const { ids, forgotten } = await play([...times(4, sure(bolt)), ...times(6, nothing)], [], { 9: null })
    expect(ids).toEqual(['Bolt-1'])
    expect(forgotten).toEqual([])
  })
})

it('looks first where something was seen before, and skips images only when nothing is left to find', async () => {
  const unchanged = times<Image>(8, 'unchanged')
  const bolt = lessClear(candidate('Bolt'))
  const { wishes } = await play([nothing, bolt, bolt, ...unchanged])
  expect(wishes.map(({ again }) => again)).toEqual([[], [], [cornersAt(0)], ...times(8, [])])
  expect(wishes.map(({ known }) => known.length)).toEqual([0, 0, 0, ...times(8, 1)])
  expect(wishes.map(({ onlyChanges }) => onlyChanges)).toEqual([...times(5, false), ...times(5, true), false])
})

it('does not skip an image before every place was searched three times', async () => {
  const wishes: Wanted[] = []
  const scanner = createScanner(
    {
      look: async (wanted) => {
        wishes.push(wanted)
        return lookAt([0], { share: 0.5, hasChanged: wishes.length === 1 })
      },
      match: async () => sure(candidate('Bolt')),
      cut: async () => LINE,
      read: async () => '',
    },
    { onCard: () => {}, onRead: () => {}, onForget: () => {}, onQuestion: () => {}, onSight: () => {} },
  )
  for (let time = 0; time < 1200; time += 150) await scanner.step(time)
  expect(wishes.map(({ onlyChanges }) => onlyChanges)).toEqual([...times(6, false), true, true])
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
