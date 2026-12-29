import { expect, it } from 'vitest'
import { deckCard } from '../../../shared/testing/deckCards.ts'
import { type Grouping, groupDeck, shownCardIds } from './groupDeck.ts'

const land = { typeLine: 'Basic Land — Mountain' }
const creature = { typeLine: 'Artifact Creature — Golem' }

const groups = (list: Parameters<typeof groupDeck>[0], grouping: Grouping) =>
  groupDeck(list, grouping).map(({ section, quantity, groups }) => [
    section,
    quantity,
    ...groups.map((group) => `${group.quantity} ${group.key}`),
  ])

it('splits the main deck by card type and keeps the other sections whole', () => {
  const list = [
    deckCard('Mountain', { quantity: 20, ...land }),
    deckCard('Golem', { quantity: 2, ...creature }),
    deckCard('Elf', { quantity: 3, typeLine: 'Creature — Elf' }),
    deckCard('Golem', { section: 'side', ...creature }),
    deckCard('Mountain', { section: 'side', ...land }),
  ]
  expect(groups(list, 'type')).toEqual([
    ['main', 25, '5 creature', '20 land'],
    ['side', 2, '2 null'],
  ])
  expect(shownCardIds(list, 'type')).toHaveLength(5)
})

it('splits the main deck by mana value or color, with the lands at the end', () => {
  const list = [
    deckCard('Mountain', { quantity: 20, manaValue: 0, ...land }),
    deckCard('Ornithopter', { manaValue: 0 }),
    deckCard('Bolt', { quantity: 4, colors: ['R'] }),
    deckCard('Charm', { quantity: 2, manaValue: 2, colors: ['W', 'R'] }),
    deckCard('Ulamog', { manaValue: 10 }),
  ]
  expect(groups(list, 'manaValue')).toEqual([['main', 28, '1 0', '4 1', '2 2', '1 7', '20 land']])
  expect(groups(list, 'color')).toEqual([['main', 28, '4 R', '2 multicolored', '2 colorless', '20 land']])
  expect(shownCardIds(list, 'color')[0]).toBe('id-Bolt')
})
