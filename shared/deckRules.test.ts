import { describe, expect, it } from 'vitest'
import type { Format } from './api.ts'
import { checkDeck, copyLimit } from './deckRules.ts'
import type { DeckCard } from './decks.ts'
import { textIn } from './messages.ts'
import { deckCard } from './testing/deckCards.ts'

const legend = (name: string, overrides: Parameters<typeof deckCard>[1] = {}) =>
  deckCard(name, { section: 'commander', typeLine: 'Legendary Creature — Elf', hasPower: true, ...overrides })
const wastes = (quantity: number) => deckCard('Wastes', { typeLine: 'Basic Land', quantity })
const messages = (format: Format | null, cards: DeckCard[]) =>
  checkDeck(format, cards).map(({ message }) => textIn('en', message))

/** Fills the deck up to its size, so only the cards under test cause problems. */
function check(format: Format, ...cards: DeckCard[]) {
  const size = ['commander', 'paupercommander', 'brawl'].includes(format) ? 100 : 60
  const used = cards.filter(({ section }) => section === 'main' || section === 'commander')
  return messages(format, [...cards, wastes(size - used.reduce((sum, { quantity }) => sum + quantity, 0))])
}

describe('60 card formats', () => {
  it('accepts 60 or more cards and 15 in the sideboard', () => {
    expect(messages('modern', [wastes(61), deckCard('Bolt', { section: 'side', quantity: 4 })])).toEqual([])
  })

  it('finds missing cards, a large sideboard and a commander', () => {
    const side = Array.from({ length: 4 }, (_, i) => deckCard(`Side ${i}`, { section: 'side', quantity: 4 }))
    expect(messages('modern', [wastes(58), ...side, legend('Omnath')])).toEqual([
      'The deck needs 1 more card.',
      'The sideboard has 16 cards, but only 15 are allowed.',
      '“Omnath” cannot be a commander in Modern.',
    ])
  })

  it('counts copies over all printings in main deck and sideboard, but not under maybe', () => {
    const copies = [
      deckCard('Bolt', { quantity: 3 }),
      deckCard('Bolt', { id: 'other', quantity: 1 }),
      deckCard('Bolt', { section: 'side', quantity: 1 }),
      deckCard('Bolt', { section: 'maybe', quantity: 4 }),
    ]
    expect(check('modern', ...copies)).toEqual(['“Bolt” is in the deck 5 times, but only 4 are allowed.'])
  })

  it.each([
    [30, 'A deck can have any number of cards named Rat Colony.', []],
    [7, 'A deck can have up to seven cards named Seven Dwarves.', []],
    [
      10,
      'A deck can have up to nine cards named Nazgûl.',
      ['“Nazgûl” is in the deck 10 times, but only 9 are allowed.'],
    ],
  ])('%i copies with "%s"', (quantity, oracleText, expected) => {
    const name = oracleText.match(/named (.*)\./)?.[1] ?? ''
    expect(check('modern', deckCard(name, { quantity, oracleText }))).toEqual(expected)
  })

  it('allows one copy of a restricted card and names cards that may not be played', () => {
    expect(
      check(
        'vintage',
        deckCard('Black Lotus', { quantity: 2, legality: 'restricted' }),
        deckCard('Ancestral Recall', { legality: 'restricted' }),
        deckCard('Shahrazad', { legality: 'banned' }),
        deckCard('Shahrazad', { section: 'side', legality: 'banned' }),
        deckCard('Delver of Secrets // Insectile Aberration', { legality: 'not_legal' }),
      ),
    ).toEqual([
      '“Black Lotus” is in the deck 2 times, but only 1 is allowed (restricted).',
      '“Shahrazad” is banned in Vintage.',
      '“Delver of Secrets” is not legal in Vintage.',
    ])
    expect(check('oldschool', deckCard('Bolt', { legality: 'not_legal', legalInOtherPrinting: true }))).toEqual([
      '“Bolt” is only legal in other printings in Old School.',
    ])
  })

  it('knows how many copies of a card are allowed over all its printings', () => {
    const [bolt, island] = [deckCard('Bolt'), deckCard('Island', { typeLine: 'Basic Land — Island' })]
    expect(copyLimit('modern', [bolt])).toBe(4)
    expect(copyLimit('commander', [bolt])).toBe(1)
    expect(copyLimit('commander', [island])).toBe(Number.POSITIVE_INFINITY)
    expect(copyLimit('oldschool', [bolt, deckCard('Bolt', { legality: 'restricted' })])).toBe(1)
    expect(copyLimit(null, [deckCard('Bolt', { legality: 'restricted' })])).toBe(Number.POSITIVE_INFINITY)
  })

  it('checks nothing without a format', () => {
    expect(messages(null, [deckCard('Bolt', { quantity: 9 })])).toEqual([])
  })
})

describe('commander', () => {
  it('wants exactly 100 different cards and one commander', () => {
    expect(messages('commander', [wastes(97)])).toEqual(['The deck needs a commander.', 'The deck needs 3 more cards.'])
    expect(messages('commander', [legend('Omnath'), wastes(100)])).toEqual(['The deck has 1 card too many.'])
    expect(check('commander', legend('Omnath'), deckCard('Sol Ring', { quantity: 2 }))).toEqual([
      '“Sol Ring” is in the deck 2 times, but only 1 is allowed.',
    ])
  })

  it.each([
    ['Legendary Creature — Elf', '', true, true],
    ['Legendary Artifact — Vehicle', '', true, true],
    ['Legendary Artifact — Spacecraft', '', true, true],
    ['Legendary Artifact — Spacecraft', 'Station', false, false],
    ['Legendary Planeswalker — Teferi', 'Teferi, Temporal Archmage can be your commander.', false, true],
    ['Legendary Planeswalker — Jace', '', false, false],
    [
      'Legendary Planeswalker — Grist',
      "As long as Grist isn't on the battlefield, it's a 1/1 Insect creature in addition to its other types.",
      false,
      true,
    ],
    ['Legendary Enchantment — Background', '', false, false],
    ['Land // Legendary Creature — Demon', '', true, false],
    ['Creature — Elf', '', true, false],
  ])('%s with "%s" and power %s can lead: %s', (typeLine, oracleText, hasPower, allowed) => {
    expect(check('commander', legend('X', { typeLine, oracleText, hasPower }))).toEqual(
      allowed ? [] : ['“X” cannot be a commander.'],
    )
  })

  const partner = 'Partner (You can have two commanders if both have partner.)'
  const friends = 'Partner—Friends forever (You can have two commanders if both have this ability.)'
  const doctor = { typeLine: 'Legendary Creature — Time Lord Doctor' }
  const background = { typeLine: 'Legendary Enchantment — Background', hasPower: false }
  it.each([
    [{ oracleText: `Flying\n${partner}` }, { oracleText: partner }, true],
    [{ oracleText: friends }, { oracleText: friends }, true],
    [{ oracleText: 'Partner with B (When this creature enters, …)' }, { oracleText: 'Partner with A' }, true],
    [{ oracleText: 'Choose a Background (You can have a Background as a second commander.)' }, background, true],
    [doctor, { oracleText: "Doctor's companion (You can have two commanders if the other is the Doctor.)" }, true],
    [{ oracleText: partner }, { oracleText: friends }, false],
    [{ oracleText: 'Partner with C' }, { oracleText: 'Partner with D' }, false],
    [{ typeLine: 'Legendary Creature — Time Lord Rogue' }, { oracleText: "Doctor's companion" }, false],
    [{ oracleText: partner }, background, false],
  ])('%j and %j can lead together: %s', (first, second, allowed) => {
    expect(check('commander', legend('A', first), legend('B', second))).toEqual(
      allowed ? [] : ['“A” and “B” cannot be commanders together.'],
    )
  })

  it('compares with the colors of both commanders', () => {
    const text = { oracleText: partner }
    expect(
      check(
        'commander',
        legend('A', { ...text, colorIdentity: ['W'] }),
        legend('B', { ...text, colorIdentity: ['R'] }),
        deckCard('Helix', { colorIdentity: ['W', 'R'] }),
        deckCard('Charm', { colorIdentity: ['U', 'B', 'R'] }),
      ),
    ).toEqual(['“Charm” does not fit the color identity of the Commander: Blue, Black.'])
  })

  it('allows only a companion in the sideboard', () => {
    const lurrus = { section: 'side' as const, oracleText: 'Companion — Each permanent card …\nLifelink' }
    expect(check('commander', legend('A'), deckCard('Lurrus', lurrus))).toEqual([])
    expect(check('commander', legend('A'), deckCard('Bolt', { section: 'side' }))).toEqual([
      'The sideboard may only hold a single companion here.',
    ])
  })
})

describe('commanders that change the deck rules', () => {
  const forest = deckCard('Forest', { typeLine: 'Basic Land — Forest', colorIdentity: ['G'], quantity: 9 })
  const passes = (rule: string, card: DeckCard) =>
    check('commander', legend('A', { oracleText: `Rulebreaker — ${rule}\nFlying` }), card).length === 0

  it.each([
    ['creature cards with mana value 7 or greater', { typeLine: 'Creature — Wurm', manaValue: 7 }, true],
    ['creature cards with mana value 7 or greater', { typeLine: 'Creature — Wurm', manaValue: 6 }, false],
    ['artifact creature and Equipment cards', { typeLine: 'Artifact — Equipment' }, true],
    ['artifact creature and Equipment cards', { typeLine: 'Artifact Creature — Golem' }, true],
    ['artifact creature and Equipment cards', { typeLine: 'Creature — Golem' }, false],
    ['Angel cards', { typeLine: 'Creature — Angel' }, true],
  ])('%s of any color: %j is fine: %s', (kinds, card, expected) => {
    const rule = `A deck with this commander can have ${kinds} of any color identity and any basic land cards.`
    expect(passes(rule, deckCard('X', { ...card, colorIdentity: ['G'] }))).toBe(expected)
    expect(passes(rule, forest)).toBe(true)
  })

  it('allows any land, one more color for spells and a larger deck', () => {
    const dual = deckCard('Dual', { typeLine: 'Land — Island Swamp', colorIdentity: ['U', 'B'] })
    expect(passes('A deck with this commander can have any land cards.', dual)).toBe(true)
    const rule = 'the color identity of instant and sorcery cards in your deck can include one color of your choice'
    const spell = (name: string, color: 'U' | 'B') =>
      deckCard(name, { typeLine: 'Instant', colorIdentity: [color], manaValue: 1 })
    const spells = [spell('Opt', 'U'), spell('Ponder', 'U'), spell('Duress', 'B')]
    expect(check('commander', legend('A', { oracleText: `Rulebreaker — ${rule}` }), ...spells)).toEqual([
      '“Duress” does not fit the color identity of the Commander: Black.',
    ])
    const oracleText = 'Rulebreaker — A deck with this commander has no maximum deck size.'
    expect(messages('commander', [legend('A', { oracleText }), wastes(250)])).toEqual([])
  })
})

describe('other formats with a commander', () => {
  it('lets a creature printed as uncommon lead in Pauper Commander', () => {
    const elf = { typeLine: 'Creature — Elf', legality: 'not_legal' as const }
    expect(check('paupercommander', legend('A', { ...elf, printedAsUncommon: true }))).toEqual([])
    expect(check('paupercommander', legend('A', elf))).toEqual(['“A” cannot be a commander.'])
  })

  it('lets planeswalkers lead in Brawl and gives colorless ones a single basic land type', () => {
    const karn = legend('Karn', { typeLine: 'Legendary Planeswalker — Karn', hasPower: false })
    const basic = (name: string, color: 'G' | 'U', quantity: number) =>
      deckCard(name, { typeLine: `Basic Land — ${name}`, colorIdentity: [color], quantity })
    expect(check('brawl', karn, basic('Forest', 'G', 30), basic('Island', 'U', 2))).toEqual([
      '“Island” does not fit the color identity of the Commander: Blue.',
    ])
  })

  it('wants a planeswalker and its signature spell in Oathbreaker', () => {
    const walker = legend('Chandra', { typeLine: 'Legendary Planeswalker — Chandra', colorIdentity: ['R'] })
    const spell = legend('Bolt', { typeLine: 'Instant', colorIdentity: ['R'] })
    expect(check('oathbreaker', walker, spell)).toEqual([])
    expect(check('oathbreaker', walker)).toEqual(['The deck needs an instant or a sorcery as signature spell.'])
    expect(check('oathbreaker', spell)).toEqual(['The deck needs a planeswalker as Oathbreaker.'])
    expect(check('oathbreaker', walker, spell, legend('Elf'))).toEqual([
      '“Elf” can be neither Oathbreaker nor signature spell.',
    ])
  })
})
