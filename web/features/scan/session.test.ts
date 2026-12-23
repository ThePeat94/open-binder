import { expect, it } from 'vitest'
import type { Entry } from '../../../shared/collections.ts'
import { type SessionRow, totalsOf, withCopy, withoutCopy } from './session.ts'

const card = (id: string) => ({ id, name: id, setCode: 'tst', collectorNumber: '1', image: null })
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
  rows = withCopy(rows, card('Bolt'), entry('Bolt'), true)
  rows = withCopy(rows, card('Bolt'), entry('Bolt', { finish: 'foil', price: 2 }), true)
  rows = withCopy(rows, card('Ring'), entry('Ring', { price: null }), true)
  rows = withCopy(rows, card('Bolt'), entry('Bolt'), true)
  expect(summary(rows)).toEqual(['2 Bolt nonfoil', '1 Ring nonfoil', '1 Bolt foil'])
  expect(totalsOf(rows)).toEqual({ cards: 4, value: 3 })
})

it('adds and takes out several copies at once', () => {
  const rows = withCopy([], card('Bolt'), entry('Bolt'), true, 5)
  const [row] = rows as [SessionRow]
  expect(summary(withoutCopy(rows, row.copy, 3))).toEqual(['2 Bolt nonfoil'])
  expect(withoutCopy(rows, row.copy, 5)).toEqual([])
})

it('takes single copies back out', () => {
  const rows = withCopy(withCopy([], card('Bolt'), entry('Bolt'), true), card('Bolt'), entry('Bolt'), true)
  const [row] = rows as [SessionRow]
  expect(summary(withoutCopy(rows, row.copy))).toEqual(['1 Bolt nonfoil'])
  expect(withoutCopy(withoutCopy(rows, row.copy), row.copy)).toEqual([])
  expect(summary(withoutCopy(rows, { ...row.copy, language: 'de' }))).toEqual(['2 Bolt nonfoil'])
})
