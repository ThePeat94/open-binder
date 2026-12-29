import { describe, expect, it } from 'vitest'
import examples from '../../../examples/deckText.json' with { type: 'json' }
import { formatDeckText, readDeckName } from './deckText.ts'
import { deckCard } from './testing/deckCards.ts'

it.each(examples)('finds the name of the deck in $name', ({ text, deckName }) => {
  expect(readDeckName(text.join('\n'))).toBe(deckName)
})

it.each([
  ['a heading like in other lists', '// About:\nName Burn'],
  ['a blank line and line ends from Windows', '\uFEFFAbout\r\n\r\nName Burn\r\n'],
])('finds the name behind %s', (_name, text) => {
  expect(readDeckName(text)).toBe('Burn')
})

it('takes a card for a card, even if it is called Name', () => {
  expect(readDeckName('Deck\nName Dropping')).toBeUndefined()
})

describe('formatDeckText', () => {
  const list = [
    deckCard('Omnath', { section: 'commander', setCode: 'znr', collectorNumber: '232' }),
    deckCard('Fire // Ice', { quantity: 2, setCode: 'apc', collectorNumber: '128' }),
    deckCard('Sol Ring // Sol Ring', { setCode: 'sld', collectorNumber: '1011★' }),
    deckCard('Duress', { section: 'side', quantity: 3 }),
    deckCard('Opt', { section: 'maybe' }),
  ]

  it('writes sections and printings that the server can read again', () => {
    const written = examples.find(({ name }) => name === 'a list that the app has written')
    expect(formatDeckText(list)).toBe(written?.text.join('\n'))
  })

  it('leaves out printings on request', () => {
    expect(formatDeckText(list.slice(3, 4), { printings: false })).toBe('Sideboard\n3 Duress\n')
    expect(formatDeckText([])).toBe('')
  })
})
