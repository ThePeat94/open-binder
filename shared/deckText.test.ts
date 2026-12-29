import { describe, expect, it } from 'vitest'
import { formatDeckText, parseDeckText } from './deckText.ts'
import examples from './examples/deckText.json' with { type: 'json' }
import { deckCard } from './testing/deckCards.ts'

describe('parseDeckText', () => {
  it.each(examples)('reads $name', ({ text, deckName, cards }) => {
    const { name, lines } = parseDeckText(text.join('\n'))
    expect(name).toBe(deckName ?? null)
    expect(lines).toEqual(
      cards.map((card) => ({
        text: text[card.line - 1]?.replace('\uFEFF', '').trim(),
        setCode: null,
        collectorNumber: null,
        fullName: card.name,
        ...card,
      })),
    )
  })
})

describe('formatDeckText', () => {
  const list = [
    deckCard('Omnath', { section: 'commander', setCode: 'znr', collectorNumber: '232' }),
    deckCard('Fire // Ice', { quantity: 2, setCode: 'apc', collectorNumber: '128' }),
    deckCard('Sol Ring // Sol Ring', { setCode: 'sld', collectorNumber: '1011★' }),
    deckCard('Duress', { section: 'side', quantity: 3 }),
    deckCard('Opt', { section: 'maybe' }),
  ]

  it('writes sections and printings that can be read again', () => {
    const text = formatDeckText(list)
    expect(text).toBe(
      `Commander\n1 Omnath (ZNR) 232\n\nDeck\n2 Fire // Ice (APC) 128\n1 Sol Ring (SLD) 1011★\n\nSideboard\n3 Duress (TST) 1\n\nMaybeboard\n1 Opt (TST) 1\n`,
    )
    const { lines } = parseDeckText(text)
    expect(lines.map(({ section, quantity, name }) => `${section} ${quantity} ${name}`)).toEqual([
      'commander 1 Omnath',
      'main 2 Fire // Ice',
      'main 1 Sol Ring',
      'side 3 Duress',
      'maybe 1 Opt',
    ])
  })

  it('leaves out printings on request', () => {
    expect(formatDeckText(list.slice(3, 4), { printings: false })).toBe('Sideboard\n3 Duress\n')
    expect(formatDeckText([])).toBe('')
  })
})
