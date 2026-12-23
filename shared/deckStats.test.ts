import { describe, expect, it } from 'vitest'
import { deckStats, mainType } from './deckStats.ts'
import { deckCard } from './testing/deckCards.ts'

const none = { lands: 0, others: 0 }

describe('deckStats', () => {
  it('counts main deck and commander, but only the price includes the sideboard', () => {
    const stats = deckStats([
      deckCard('Omnath', { section: 'commander', typeLine: 'Legendary Creature — Elemental', manaValue: 4, price: 10 }),
      deckCard('Bolt', { quantity: 3, typeLine: 'Instant', manaValue: 1, price: 0.5 }),
      deckCard('Ulamog', { typeLine: 'Legendary Creature — Eldrazi', manaValue: 11 }),
      deckCard('Mountain', { quantity: 2, typeLine: 'Basic Land — Mountain', manaValue: 0, price: 0.1 }),
      deckCard('Duress', { section: 'side', quantity: 2, typeLine: 'Sorcery', price: 1 }),
      deckCard('Opt', { section: 'maybe', typeLine: 'Instant', price: 99 }),
    ])
    expect(stats).toMatchObject({
      curve: [0, 3, 0, 0, 1, 0, 0, 1],
      averageManaValue: 18 / 5,
      types: { creature: 2, instant: 3, land: 2, sorcery: 0 },
      price: expect.closeTo(13.7),
      withoutPrice: 1,
    })
    expect(deckStats([]).averageManaValue).toBeNull()
  })

  it('counts colored symbols, hybrid ones for both colors', () => {
    const { symbols } = deckStats([
      deckCard('A', { quantity: 2, manaCost: '{2}{R}{R/W}' }),
      deckCard('B', { manaCost: '{X}{U/P}{2/B}{C} // {G}' }),
    ])
    expect(symbols).toEqual({ W: 2, U: 1, B: 1, R: 4, G: 1, C: 1 })
  })

  it.each([
    ['Basic Land — Forest', '({T}: Add {G}.)', { G: 1 }],
    ['Land', '{T}: Add {C}.\n{T}: Add {W} or {U}. This land deals 1 damage to you.', { W: 1, U: 1, C: 1 }],
    [
      'Land',
      '{T}, Pay 1 life, Sacrifice this land: Search your library for a Forest or Island card, put it …',
      { G: 1, U: 1 },
    ],
    ['Land', '{T}, Sacrifice this land: Search your library for a basic land card, put it …', { R: 1, B: 1 }],
    ['Land', '{T}: Add one mana of any color.', { R: 1, B: 1 }],
    ['Land', '{7}, {T}: Search your library for a colorless creature card, reveal it …', {}],
  ])('finds the mana of %s with "%s"', (typeLine, oracleText, expected) => {
    const { sources } = deckStats([
      deckCard('Spell', { typeLine: 'Instant', manaCost: '{R}{B}' }),
      deckCard('X', { typeLine, oracleText }),
    ])
    const lands = Object.entries(expected).map(([mana, count]) => [mana, { lands: count, others: 0 }])
    expect(sources).toEqual({ W: none, U: none, B: none, R: none, G: none, C: none, ...Object.fromEntries(lands) })
  })

  it('counts creatures and artifacts that make mana apart from lands, but no rituals and Treasures', () => {
    const { sources } = deckStats([
      deckCard('Elf', { typeLine: 'Creature — Elf', oracleText: '{T}: Add {G}.', manaCost: '{G}', quantity: 4 }),
      deckCard('Ritual', { typeLine: 'Instant', oracleText: 'Add {B}{B}{B}.', manaCost: '{B}' }),
      deckCard('Thief', {
        typeLine: 'Creature — Human',
        oracleText: `Create a Treasure token. (It's an artifact with "{T}, Sacrifice this token: Add one mana of any color.")`,
      }),
    ])
    expect(sources).toMatchObject({ G: { lands: 0, others: 4 }, B: none })
  })
})

it.each([
  ['Artifact Creature — Golem', 'creature'],
  ['Land Creature — Forest Dryad', 'land'],
  ['Enchantment — Aura', 'enchantment'],
  ['Sorcery // Land', 'sorcery'],
  ['Conspiracy', 'other'],
])('lists %s under %s', (typeLine, expected) => {
  expect(mainType(typeLine)).toBe(expected)
})
