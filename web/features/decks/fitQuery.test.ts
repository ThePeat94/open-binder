import { expect, it } from 'vitest'
import { deckCard } from '../../../shared/testing/deckCards.ts'
import { commanderQuery, fitQuery } from './fitQuery.ts'

const krenko = deckCard('Krenko', { section: 'commander', colorIdentity: ['R'] })
const partner = deckCard('Partner', { section: 'commander', colorIdentity: ['G', 'R'] })
const golem = deckCard('Golem', { section: 'commander' })

it.each([
  ['without a format', '', { format: null, list: [krenko] }, 'main'],
  ['the format', 'f:modern', { format: 'modern', list: [deckCard('Bolt', { colorIdentity: ['R'] })] }, 'main'],
  ['a missing commander', 'f:commander', { format: 'commander', list: [] }, 'main'],
  ['the colors of two commanders', 'f:commander id:rg', { format: 'commander', list: [krenko, partner] }, 'main'],
  ['a colorless commander', 'f:commander id:c', { format: 'commander', list: [golem] }, 'side'],
  ['another commander', 'f:commander', { format: 'commander', list: [krenko] }, 'commander'],
  ['an uncommon commander', '', { format: 'paupercommander', list: [] }, 'commander'],
  ['the commons around it', 'f:paupercommander id:r', { format: 'paupercommander', list: [krenko] }, 'main'],
] as const)('respects %s', (_name, query, { format, list }, target) => {
  expect(fitQuery({ format, list: [...list] }, target)).toBe(query)
})

it.each([
  ['commander', 't:legendary t:creature'],
  ['oathbreaker', 't:planeswalker'],
  ['paupercommander', 't:creature r:uncommon'],
] as const)('looks for the cards that can lead a deck: %s', (format, query) => {
  expect(commanderQuery(format)).toBe(query)
})
