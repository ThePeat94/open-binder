import { expect, it } from 'vitest'
import { deckCard } from '../../../shared/testing/deckCards.ts'
import { groupDeck, shownCardIds } from './groupDeck.ts'

const land = { typeLine: 'Basic Land — Mountain' }
const creature = { typeLine: 'Artifact Creature — Golem' }

it('splits the main deck by card type and keeps the other sections whole', () => {
  const list = [
    deckCard('Mountain', { quantity: 20, ...land }),
    deckCard('Golem', { quantity: 2, ...creature }),
    deckCard('Elf', { quantity: 3, typeLine: 'Creature — Elf' }),
    deckCard('Golem', { section: 'side', ...creature }),
    deckCard('Mountain', { section: 'side', ...land }),
  ]
  expect(
    groupDeck(list).map(({ section, quantity, groups }) => [
      section,
      quantity,
      ...groups.map((group) => `${group.quantity} ${group.type}`),
    ]),
  ).toEqual([
    ['main', 25, '5 creature', '20 land'],
    ['side', 2, '2 null'],
  ])
  expect(shownCardIds(list)).toHaveLength(5)
})
