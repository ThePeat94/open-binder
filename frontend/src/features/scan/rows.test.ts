import { describe, expect, it } from 'vitest'
import type { Finish } from '../../shared/collections.ts'
import type { ScanPrinting } from '../../shared/scan/api.ts'
import {
  addScan,
  addToQuantity,
  finishReading,
  forgetScan,
  putBackRows,
  quickLanguages,
  removeRows,
  rowMeant,
  type ScannedCard,
  type SessionRow,
  setKind,
  setPrinting,
  stopReading,
  toRow,
  totalsOf,
} from './rows.ts'

const card = (id: string, finishes: Finish[] = ['nonfoil', 'foil']): ScannedCard => ({
  id,
  name: id,
  flavorName: null,
  thumb: null,
  setCode: 'tst',
  setName: 'Test',
  collectorNumber: '1',
  releasedAt: '2020-01-01',
  finishes,
  prices: { nonfoil: 0.5, foil: 2, etched: null },
})
let ids = 0
const row = (id: string, changes: Partial<SessionRow> = {}): SessionRow => ({
  id: ++ids,
  card: card(id),
  printings: [card(id), card('Other')],
  isCertain: true,
  isReading: false,
  finish: 'nonfoil',
  language: 'en',
  condition: 'near_mint',
  quantity: 1,
  ...changes,
})
const pile = (...rows: SessionRow[]) => rows.reduce(addScan, [])
const summary = (rows: SessionRow[]) => rows.map(({ card, finish, quantity }) => `${quantity} ${card.id} ${finish}`)
const idOf = (rows: SessionRow[], name: string) => rows.find(({ card }) => card.id === name)?.id as number

it('keeps of every printing only what the list shows', () => {
  const printing = { ...card('Bolt', ['foil']), oracleId: 'bolt', image: '/bolt.jpg', sameLook: true } as ScanPrinting
  const found = { printing, printings: [printing], isCertain: false, language: null }
  const added = toRow(found, { finish: 'nonfoil', language: 'de', condition: 'near_mint' }, { id: 7, isReading: true })
  expect(added.card).toEqual(card('Bolt', ['foil']))
  expect(added.printings).toEqual([card('Bolt', ['foil'])])
  expect(added).toMatchObject({ id: 7, finish: 'foil', language: 'de', quantity: 1, isReading: true, scans: [7] })
})

it('adds up equal copies in one row, the latest first', () => {
  const rows = pile(row('Bolt'), row('Bolt', { finish: 'foil' }), row('Ring', { finish: 'etched' }), row('Bolt'))
  expect(summary(rows)).toEqual(['2 Bolt nonfoil', '1 Ring etched', '1 Bolt foil'])
  expect(totalsOf(rows)).toEqual({ cards: 4, value: 3 })
})

describe('a row whose number is still being read', () => {
  const reading = (name: string, changes: Partial<SessionRow> = {}) => row(name, { isReading: true, ...changes })

  it('stands alone until then', () => {
    expect(summary(pile(row('Bolt'), reading('Bolt'), row('Bolt')))).toEqual(['2 Bolt nonfoil', '1 Bolt nonfoil'])
  })

  it('becomes the printing that was read, together with equal copies, and stays in its place', () => {
    const [older, open] = [row('Other', { isCertain: false }), reading('Bolt', { quantity: 2 })]
    const rows = pile(older, open, row('Ring'))
    const read = finishReading(rows, { ...open, card: card('Other'), isReading: false })
    expect(summary(read)).toEqual(['1 Ring nonfoil', '3 Other nonfoil'])
    expect(read[1]).toMatchObject({ id: open.id, isCertain: false, isReading: false })
  })

  it('does not come back when the person has removed it or chosen the printing', () => {
    const open = reading('Bolt')
    const read = { ...open, isReading: false, card: card('Other') }
    expect(finishReading([], read)).toEqual([])
    const chosen = setPrinting([open], open.id, card('Bolt'), 1)
    expect(summary(finishReading(chosen, read))).toEqual(['1 Bolt nonfoil'])
  })

  it('is an ordinary one when nobody reads it any more', () => {
    const rows = stopReading(pile(row('Bolt'), reading('Bolt'), reading('Ring')))
    expect(summary(rows)).toEqual(['1 Ring nonfoil', '2 Bolt nonfoil'])
    expect(rows.some(({ isReading }) => isReading)).toBe(false)
  })
})

it('changes the number of copies, and a row without any is gone', () => {
  const rows = pile(row('Bolt'), row('Ring'))
  expect(summary(addToQuantity(rows, idOf(rows, 'Bolt'), 4))).toEqual(['1 Ring nonfoil', '5 Bolt nonfoil'])
  expect(summary(addToQuantity(rows, idOf(rows, 'Bolt'), -2))).toEqual(['1 Ring nonfoil'])
})

it('moves copies to the printing that the person chose and keeps their place in the list', () => {
  const rows = pile(row('Bolt', { isCertain: false, quantity: 3 }), row('Ring'))
  const one = setPrinting(rows, idOf(rows, 'Bolt'), card('Other', ['foil']), 1)
  expect(summary(one)).toEqual(['1 Ring nonfoil', '1 Other foil', '2 Bolt nonfoil'])
  expect(one.map(({ isCertain }) => isCertain)).toEqual([true, true, false])
  expect(new Set(one.map(({ id }) => id)).size).toBe(3)
  const all = setPrinting(one, idOf(one, 'Bolt'), card('Other', ['foil']), 2)
  expect(summary(all)).toEqual(['1 Ring nonfoil', '3 Other foil'])
})

it('remembers that the person confirmed a guess', () => {
  const rows = pile(row('Bolt', { isCertain: false, quantity: 2 }))
  expect(setPrinting(rows, idOf(rows, 'Bolt'), card('Bolt'), 1)).toMatchObject([{ isCertain: true, quantity: 2 }])
})

describe('language and finish that the person sets', () => {
  it('count for one copy and leave the others as they are', () => {
    const rows = pile(row('Bolt', { quantity: 3 }), row('Ring'))
    const id = idOf(rows, 'Bolt')
    const one = setKind(rows, id, { finish: 'foil' }, 1)
    expect(summary(one)).toEqual(['1 Ring nonfoil', '1 Bolt foil', '2 Bolt nonfoil'])
    expect(one[1]?.id).toBe(id)
    const german = setKind(one, id, { language: 'de' }, 1)
    expect(german[1]).toMatchObject({ id, finish: 'foil', language: 'de', quantity: 1 })
    const back = setKind(setKind(german, id, { language: 'en' }, 1), id, { finish: 'nonfoil' }, 1)
    expect(summary(back)).toEqual(['1 Ring nonfoil', '3 Bolt nonfoil'])
  })

  it('cannot be a finish in which the card does not exist', () => {
    const rows = pile(row('Bolt', { card: card('Bolt', ['nonfoil']) }))
    expect(summary(setKind(rows, idOf(rows, 'Bolt'), { finish: 'foil' }, 1))).toEqual(['1 Bolt nonfoil'])
  })

  it('do not hide that the printing was only guessed', () => {
    const rows = pile(row('Bolt', { finish: 'foil', isCertain: false }), row('Bolt'))
    const together = setKind(rows, rows[0]?.id as number, { finish: 'foil' }, 1)
    expect(together).toMatchObject([{ quantity: 2, isCertain: false }])
  })

  it('are kept until the small print is read, for all copies', () => {
    const open = row('Bolt', { isReading: true, quantity: 2 })
    const rows = setKind(setKind([open], open.id, { finish: 'foil' }, 1), open.id, { language: 'de' }, 1)
    expect(rows).toMatchObject([{ id: open.id, quantity: 2, chosen: { finish: 'foil', language: 'de' } }])
    expect(stopReading(rows)).toMatchObject([{ finish: 'foil', language: 'de', chosen: undefined }])
  })
})

describe('a copy that is scanned again', () => {
  const scan = (name: string, id: number, changes: Partial<SessionRow> = {}) => row(name, { scans: [id], ...changes })

  it('goes, and the others stay', () => {
    const rows = pile(scan('Bolt', 1), scan('Ring', 2), scan('Bolt', 3))
    expect(summary(forgetScan(rows, 1))).toEqual(['1 Bolt nonfoil', '1 Ring nonfoil'])
    expect(summary(forgetScan(forgetScan(rows, 1), 3))).toEqual(['1 Ring nonfoil'])
    expect(forgetScan(rows, 4)).toEqual(rows)
  })

  it('is found after its small print was read together with equal copies', () => {
    const open = scan('Bolt', 2, { isReading: true })
    const rows = finishReading(pile(scan('Other', 1), open), { ...open, card: card('Other'), isReading: false })
    expect(summary(rows)).toEqual(['2 Other nonfoil'])
    expect(rows[0]?.scans).toEqual([1, 2])
  })

  it('is the latest one when only one of several was changed', () => {
    const rows = pile(scan('Bolt', 1), scan('Bolt', 2))
    const foil = setKind(rows, idOf(rows, 'Bolt'), { finish: 'foil' }, 1)
    expect(summary(forgetScan(foil, 2))).toEqual(['1 Bolt nonfoil'])
    expect(summary(forgetScan(foil, 1))).toEqual(['1 Bolt foil'])
    expect(summary(forgetScan(addToQuantity(rows, idOf(rows, 'Bolt'), -1), 2))).toEqual(['1 Bolt nonfoil'])
  })

  it('is not taken from what was scanned since the others went to a collection', () => {
    const gone = pile(scan('Bolt', 1))
    const rest = removeRows(addScan(gone, scan('Bolt', 2)), gone)
    expect(summary(forgetScan(rest, 1))).toEqual(['1 Bolt nonfoil'])
    expect(summary(forgetScan(putBackRows(rest, gone), 1))).toEqual(['1 Bolt nonfoil'])
    expect(forgetScan(rest, 2)).toEqual([])
  })
})

it('takes a tap right after a new card for the card that was there before', () => {
  const rows = pile(row('Bolt'), row('Ring'), row('Elf'))
  const [elf, ring, bolt] = rows as [SessionRow, SessionRow, SessionRow]
  expect(rowMeant(rows, elf, 100)).toBe(ring)
  expect(rowMeant(rows, ring, 100)).toBe(bolt)
  expect(rowMeant(rows, bolt, 100)).toBe(bolt)
  expect(rowMeant(rows, elf, 1000)).toBe(elf)
})

it('offers the most likely languages, always in the same order', () => {
  const rows = [row('Bolt'), row('Ring', { language: 'ja' }), row('Elf', { language: 'fr' })]
  const [bolt, ring] = rows as [SessionRow, SessionRow]
  expect(quickLanguages(rows, bolt, ['en', 'de', 'en'], 3)).toEqual(['en', 'de', 'ja'])
  expect(quickLanguages(rows, ring, ['en', 'de', 'en'], 2)).toEqual(['en', 'ja'])
  expect(quickLanguages([bolt], bolt, ['en', 'en', 'en'], 3)).toEqual(['en'])
})

it('keeps what is scanned while the others go to a collection, and takes those back', () => {
  const gone = pile(row('Bolt', { quantity: 2 }), row('Ring'))
  const meanwhile = [row('Bolt'), row('Elf')].reduce(addScan, gone)
  const rest = removeRows(meanwhile, gone)
  expect(summary(rest)).toEqual(['1 Elf nonfoil', '1 Bolt nonfoil'])
  expect(summary(putBackRows(rest, gone))).toEqual(['1 Elf nonfoil', '1 Ring nonfoil', '3 Bolt nonfoil'])
  const later = pile(row('Ring'))
  expect(summary(putBackRows(later, gone))).toEqual(['2 Ring nonfoil', '2 Bolt nonfoil'])
})

describe('equal copies that come together', () => {
  const [EARLIER, LATER] = [1, 2]
  const guess = (scan: number) => row('Bolt', { isCertain: false, scans: [scan] })
  const sure = (scan: number) => row('Bolt', { isCertain: true, scans: [scan] })
  const isCertain = ([first]: SessionRow[]) => first?.isCertain

  it('move to the top with a new copy, which says whether the printing is certain', () => {
    const [before, added] = [guess(EARLIER), sure(LATER)]
    const rows = addScan([row('Ring'), before], added)
    expect(summary(rows)).toEqual(['2 Bolt nonfoil', '1 Ring nonfoil'])
    expect(rows[0]).toMatchObject({ id: before.id, isCertain: true, scans: [EARLIER, LATER] })
    expect(isCertain(addScan([sure(EARLIER)], guess(LATER)))).toBe(false)
  })

  it('stay at the upper place when a number was read, and are only certain when both were', () => {
    const [equal, open] = [guess(EARLIER), { ...sure(LATER), isReading: true }]
    const read = { ...open, isReading: false, scans: [] }
    const rows = finishReading([equal, row('Ring'), open], read)
    expect(summary(rows)).toEqual(['2 Bolt nonfoil', '1 Ring nonfoil'])
    expect(rows[0]).toMatchObject({ id: open.id, isCertain: false, scans: [EARLIER, LATER] })
    expect(isCertain(finishReading([sure(EARLIER), open], { ...read, isCertain: false }))).toBe(false)
    expect(isCertain(finishReading([sure(EARLIER), open], read))).toBe(true)
  })

  it('move to the end when they come back, and are as certain as those that come back', () => {
    const [returned, since] = [sure(EARLIER), guess(LATER)]
    const rows = putBackRows([since, row('Ring')], [returned])
    expect(summary(rows)).toEqual(['1 Ring nonfoil', '2 Bolt nonfoil'])
    expect(rows[1]).toMatchObject({ id: returned.id, isCertain: true, scans: [EARLIER, LATER] })
    expect(isCertain(putBackRows([sure(LATER)], [guess(EARLIER)]))).toBe(false)
  })

  it('stay where the changed ones are, and are only certain when both were or the person chose the printing', () => {
    const [equal, foil] = [guess(EARLIER), { ...sure(LATER), finish: 'foil' as const }]
    const rows = setKind([equal, row('Ring'), foil], foil.id, { finish: 'nonfoil' }, 1)
    expect(summary(rows)).toEqual(['1 Ring nonfoil', '2 Bolt nonfoil'])
    expect(rows[1]).toMatchObject({ id: foil.id, isCertain: false, scans: [EARLIER, LATER] })
    const other = row('Other', { isCertain: false, scans: [LATER] })
    expect(setPrinting([equal, other], other.id, card('Bolt'), 1)).toMatchObject([
      { id: other.id, isCertain: true, quantity: 2, scans: [EARLIER, LATER] },
    ])
  })

  it('split into the changed ones, which are the latest, and the others with a new number', () => {
    const three = row('Bolt', { quantity: 3, scans: [1, 2, 3] })
    const rows = setKind([three], three.id, { finish: 'foil' }, 2)
    expect(rows).toMatchObject([
      { id: three.id, finish: 'foil', quantity: 2, scans: [2, 3] },
      { finish: 'nonfoil', quantity: 1, scans: [1] },
    ])
    expect(rows[1]?.id).not.toBe(three.id)
  })
})
