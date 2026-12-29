import type { DeckCard, Section } from './decks.ts'

/** Written like the headings of other lists too, for example "// About:" or "About (3 cards)". */
const ABOUT = /^((\/\/|#+)\s*)?about\s*[:([]*\s*\d*\s*(cards|karten)?\s*[)\]]*\s*:?$/i

/** The name of the deck, which Arena writes above its lists. */
export function readDeckName(text: string): string | undefined {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const line = lines.findLast((line, index) => line.startsWith('Name ') && ABOUT.test(lines[index - 1] ?? ''))
  return line?.slice('Name '.length).trim()
}

const EXPORT_HEADING: [Section, string][] = [
  ['commander', 'Commander'],
  ['main', 'Deck'],
  ['side', 'Sideboard'],
  ['maybe', 'Maybeboard'],
]

/** Cards with the same name on both sides are only known by the single name. */
export function listName(name: string): string {
  const [front = name, back] = name.split(' // ')
  return front === back ? front : name
}

/** Written so that Arena, Moxfield and the import can read it. Shops often want it without printings. */
export function formatDeckText(list: DeckCard[], { printings = true } = {}): string {
  const blocks = EXPORT_HEADING.flatMap(([section, heading]) => {
    const lines = list
      .filter((card) => card.section === section)
      .map(({ quantity, card }) => {
        const printing = printings ? ` (${card.setCode.toUpperCase()}) ${card.collectorNumber}` : ''
        return `${quantity} ${listName(card.name)}${printing}`
      })
    return lines.length ? [[heading, ...lines].join('\n')] : []
  })
  return blocks.length ? `${blocks.join('\n\n')}\n` : ''
}
