import { describe, expect, it } from 'vitest'
import { formatDeckText, parseDeckText } from './deckText.ts'
import { deckCard } from './testing/deckCards.ts'

const read = (text: string) =>
  parseDeckText(text).lines.map(({ section, quantity, name, setCode, collectorNumber }) =>
    [section, quantity, name, setCode, collectorNumber].filter((value) => value !== null).join(' | '),
  )
const cards = (count: number) => Array.from({ length: count }, (_, index) => `1 Card ${index}`).join('\n')

describe('parseDeckText', () => {
  it.each([
    ['4 Lightning Bolt', 'main | 4 | Lightning Bolt'],
    ['4x Lightning Bolt (CLU) 141', 'main | 4 | Lightning Bolt | clu | 141'],
    ['1 Sol Ring (PLST) C21-263 *F* #ramp #staple', 'main | 1 | Sol Ring | plst | C21-263'],
    ['1x Sol Ring (cmm) 396 *F* [Ramp] ^Have,#37d67a^', 'main | 1 | Sol Ring | cmm | 396'],
    ['1x Atraxa (2x2) 190 [Commander{top}]', 'commander | 1 | Atraxa | 2x2 | 190'],
    ['1x Opt (dom) 60 [Maybeboard{noDeck}{noPrice},Draw]', 'maybe | 1 | Opt | dom | 60'],
    ['1x Atraxa (C16) *CMDR*', 'commander | 1 | Atraxa | c16'],
    ['1 [C21#263] Sol Ring # !Commander', 'commander | 1 | Sol Ring | c21 | 263'],
    ['4 [M10] Lightning Bolt', 'main | 4 | Lightning Bolt | m10'],
    ['4 Lightning Bolt <146> [M10] (F)', 'main | 4 | Lightning Bolt | m10 | 146'],
    ['SB: 3 Smash to Smithereens', 'side | 3 | Smash to Smithereens'],
    ['1 Fire // Ice', 'main | 1 | Fire // Ice'],
    ['4 x Opt', 'main | 4 | Opt'],
    ['1 X', 'main | 1 | X'],
    ['1 X (UST) 137', 'main | 1 | X | ust | 137'],
    ['1 X-23, Deadly Weapon', 'main | 1 | X-23, Deadly Weapon'],
    ['1996 World Champion', 'main | 1 | 1996 World Champion'],
    ['Sol Ring', 'main | 1 | Sol Ring'],
  ])('reads %j', (text, expected) => {
    expect(read(text)).toEqual([expected])
  })

  it('reads an Arena list with name, commander and companion', () => {
    const list = parseDeckText(
      [
        ...['About', 'Name Izzet Phoenix', '', 'Commander', '1 Omnath (ZNR) 232', ''],
        ...['Companion', '1 Lurrus of the Dream-Den (IKO) 226', '', 'Deck', '4 Opt (DOM) 60', ''],
        ...['Sideboard', '1 Lurrus of the Dream-Den (IKO) 226', '2 Duress (M19) 94'],
      ].join('\r\n'),
    )
    expect(list.name).toBe('Izzet Phoenix')
    expect(list.lines.map(({ line, section, name }) => [line, section, name])).toEqual([
      [5, 'commander', 'Omnath'],
      [11, 'main', 'Opt'],
      [14, 'side', 'Lurrus of the Dream-Den'],
      [15, 'side', 'Duress'],
    ])
    expect(read('Companion\n1 Lurrus\n\nDeck\n4 Opt')).toEqual(['side | 1 | Lurrus', 'main | 4 | Opt'])
  })

  it('understands headings with counts, comments and card types', () => {
    const text = `// My deck
      Commander (1)
      1 Omnath

      Creatures (2):
      2 Llanowar Elves
      Lands: 1
      1 Forest
      SIDEBOARD:
      1 Duress
      //Maybeboard
      1 Opt`
    expect(read(text)).toEqual([
      'commander | 1 | Omnath',
      'main | 2 | Llanowar Elves',
      'main | 1 | Forest',
      'side | 1 | Duress',
      'maybe | 1 | Opt',
    ])
  })

  it('takes the part behind a blank line of an MTGO list as sideboard or commander', () => {
    const last = (text: string) => read(text).at(-1)
    expect(last(`${cards(60)}\n\n3 Duress`)).toBe('side | 3 | Duress')
    expect(last(`${cards(99)}\n\n1 Omnath`)).toBe('commander | 1 | Omnath')
    expect(last(`${cards(20)}\n\n3 Duress`)).toBe('main | 3 | Duress')
    expect(last(`${cards(60)}\n\n4 Opt\n\n3 Duress`)).toBe('main | 3 | Duress')
    expect(last(`Creatures\n${cards(60)}\n\n3 Duress`)).toBe('main | 3 | Duress')
  })

  it('reads MTGO .dek files', () => {
    const text = `<?xml version="1.0" encoding="utf-8"?>
<Deck xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <NetDeckID>0</NetDeckID>
  <Cards CatID="1" Quantity="4" Sideboard="false" Name="Urza&apos;s Tower" Annotation="0" />
  <Cards CatID="2" Quantity="2" Sideboard="true" Name="Minsc &amp; Boo, Timeless Heroes" Annotation="0" />
</Deck>`
    expect(read(text)).toEqual(["main | 4 | Urza's Tower", 'side | 2 | Minsc & Boo, Timeless Heroes'])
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
    expect(read(text)).toEqual([
      'commander | 1 | Omnath | znr | 232',
      'main | 2 | Fire // Ice | apc | 128',
      'main | 1 | Sol Ring | sld | 1011★',
      'side | 3 | Duress | tst | 1',
      'maybe | 1 | Opt | tst | 1',
    ])
  })

  it('leaves out printings on request', () => {
    expect(formatDeckText(list.slice(3, 4), { printings: false })).toBe('Sideboard\n3 Duress\n')
    expect(formatDeckText([])).toBe('')
  })
})
