import { expect, it } from 'vitest'
import type { Entry } from '../../../shared/collections.ts'
import {
  type SessionRow,
  totalsOf,
  withCertainty,
  withCopy,
  withoutCopy,
  withoutRows,
  withPrinting,
  withRows,
} from './session.ts'

const card = (id: string) => ({
  id,
  name: id,
  setCode: 'tst',
  setName: 'Test',
  collectorNumber: '1',
  releasedAt: '2020-01-01',
  finishes: [],
})
const scan = (id: string, isCertain = true) => ({ card: card(id), printings: [card(id), card('Other')], isCertain })
const entry = (cardId: string, overrides: Partial<Entry> = {}): Entry => ({
  id: 1,
  collectionId: 1,
  collectionName: 'Box',
  cardId,
  finish: 'nonfoil',
  language: 'en',
  condition: 'near_mint',
  quantity: 40,
  price: 0.5,
  ...overrides,
})
const summary = (rows: SessionRow[]) => rows.map(({ card, copy, quantity }) => `${quantity} ${card.id} ${copy.finish}`)

it('counts only the scanned copies, one row per kind and the latest first', () => {
  let rows: SessionRow[] = []
  rows = withCopy(rows, scan('Bolt'), entry('Bolt'))
  rows = withCopy(rows, scan('Bolt'), entry('Bolt', { finish: 'foil', price: 2 }))
  rows = withCopy(rows, scan('Ring'), entry('Ring', { price: null }))
  rows = withCopy(rows, scan('Bolt'), entry('Bolt'))
  expect(summary(rows)).toEqual(['2 Bolt nonfoil', '1 Ring nonfoil', '1 Bolt foil'])
  expect(totalsOf(rows)).toEqual({ cards: 4, value: 3 })
})

it('adds and takes out several copies at once', () => {
  const rows = withCopy([], scan('Bolt'), entry('Bolt'), 5)
  const [row] = rows as [SessionRow]
  expect(summary(withoutCopy(rows, row.copy, 3))).toEqual(['2 Bolt nonfoil'])
  expect(withoutCopy(rows, row.copy, 5)).toEqual([])
})

it('takes single copies back out', () => {
  const rows = withCopy(withCopy([], scan('Bolt'), entry('Bolt')), scan('Bolt'), entry('Bolt'))
  const [row] = rows as [SessionRow]
  expect(summary(withoutCopy(rows, row.copy))).toEqual(['1 Bolt nonfoil'])
  expect(withoutCopy(withoutCopy(rows, row.copy), row.copy)).toEqual([])
  expect(summary(withoutCopy(rows, { ...row.copy, language: 'de' }))).toEqual(['2 Bolt nonfoil'])
})

it('moves copies to the printing that the person chose and keeps their place in the list', () => {
  const guessed = withCopy([], scan('Bolt', false), entry('Bolt'), 3)
  const rows = withCopy(guessed, scan('Ring'), entry('Ring'))
  const { copy } = guessed[0] as SessionRow
  const one = withPrinting(rows, copy, card('Other'), entry('Other', { price: 9 }), 1)
  expect(summary(one)).toEqual(['1 Ring nonfoil', '1 Other nonfoil', '2 Bolt nonfoil'])
  expect(one.map(({ isCertain, price }) => [isCertain, price])).toEqual([
    [true, 0.5],
    [true, 9],
    [false, 0.5],
  ])
  const all = withPrinting(one, copy, card('Other'), entry('Other'), 2)
  expect(summary(all)).toEqual(['1 Ring nonfoil', '3 Other nonfoil'])
})

it('remembers that the person confirmed a guess', () => {
  const rows = withCopy([], scan('Bolt', false), entry('Bolt'))
  const { copy } = rows[0] as SessionRow
  expect(withCertainty(rows, copy)[0]?.isCertain).toBe(true)
})

it('keeps what is scanned while the others go to a collection, and takes those back', () => {
  const gone = withCopy(withCopy([], scan('Bolt'), entry('Bolt'), 2), scan('Ring'), entry('Ring'))
  const meanwhile = withCopy(withCopy(gone, scan('Bolt'), entry('Bolt')), scan('Elf'), entry('Elf'))
  const rest = withoutRows(meanwhile, gone)
  expect(summary(rest)).toEqual(['1 Elf nonfoil', '1 Bolt nonfoil'])
  expect(summary(withRows(rest, gone))).toEqual(['1 Elf nonfoil', '1 Ring nonfoil', '3 Bolt nonfoil'])
})
