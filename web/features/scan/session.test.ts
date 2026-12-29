import { expect, it } from 'vitest'
import type { Finish } from '../../../shared/collections.ts'
import {
  type ScannedCard,
  type SessionRow,
  totalsOf,
  withoutRows,
  withPrinting,
  withQuantity,
  withRow,
  withRows,
} from './session.ts'

const card = (id: string, finishes: Finish[] = ['nonfoil', 'foil']): ScannedCard => ({
  id,
  name: id,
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
  finish: 'nonfoil',
  language: 'en',
  condition: 'near_mint',
  quantity: 1,
  ...changes,
})
const pile = (...rows: SessionRow[]) => rows.reduce(withRow, [])
const summary = (rows: SessionRow[]) => rows.map(({ card, finish, quantity }) => `${quantity} ${card.id} ${finish}`)
const idOf = (rows: SessionRow[], name: string) => rows.find(({ card }) => card.id === name)?.id as number

it('adds up equal copies in one row, the latest first', () => {
  const rows = pile(row('Bolt'), row('Bolt', { finish: 'foil' }), row('Ring', { finish: 'etched' }), row('Bolt'))
  expect(summary(rows)).toEqual(['2 Bolt nonfoil', '1 Ring etched', '1 Bolt foil'])
  expect(totalsOf(rows)).toEqual({ cards: 4, value: 3 })
})

it('changes the number of copies, and a row without any is gone', () => {
  const rows = pile(row('Bolt'), row('Ring'))
  expect(summary(withQuantity(rows, idOf(rows, 'Bolt'), 5))).toEqual(['1 Ring nonfoil', '5 Bolt nonfoil'])
  expect(summary(withQuantity(rows, idOf(rows, 'Bolt'), 0))).toEqual(['1 Ring nonfoil'])
})

it('moves copies to the printing that the person chose and keeps their place in the list', () => {
  const rows = pile(row('Bolt', { isCertain: false, quantity: 3 }), row('Ring'))
  const one = withPrinting(rows, idOf(rows, 'Bolt'), card('Other', ['foil']), 1)
  expect(summary(one)).toEqual(['1 Ring nonfoil', '1 Other foil', '2 Bolt nonfoil'])
  expect(one.map(({ isCertain }) => isCertain)).toEqual([true, true, false])
  expect(new Set(one.map(({ id }) => id)).size).toBe(3)
  const all = withPrinting(one, idOf(one, 'Bolt'), card('Other', ['foil']), 2)
  expect(summary(all)).toEqual(['1 Ring nonfoil', '3 Other foil'])
})

it('remembers that the person confirmed a guess', () => {
  const rows = pile(row('Bolt', { isCertain: false, quantity: 2 }))
  expect(withPrinting(rows, idOf(rows, 'Bolt'), card('Bolt'), 1)).toMatchObject([{ isCertain: true, quantity: 2 }])
})

it('keeps what is scanned while the others go to a collection, and takes those back', () => {
  const gone = pile(row('Bolt', { quantity: 2 }), row('Ring'))
  const meanwhile = [row('Bolt'), row('Elf')].reduce(withRow, gone)
  const rest = withoutRows(meanwhile, gone)
  expect(summary(rest)).toEqual(['1 Elf nonfoil', '1 Bolt nonfoil'])
  expect(summary(withRows(rest, gone))).toEqual(['1 Elf nonfoil', '1 Ring nonfoil', '3 Bolt nonfoil'])
  const later = pile(row('Ring'))
  expect(summary(withRows(later, gone))).toEqual(['2 Ring nonfoil', '2 Bolt nonfoil'])
})
