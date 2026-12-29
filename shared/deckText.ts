import type { DeckCard, Section } from './decks.ts'

export type DeckLine = {
  line: number
  text: string
  section: Section
  quantity: number
  name: string
  setCode: string | null
  collectorNumber: string | null
  /** The name with everything behind it, because some names end in brackets themselves. */
  fullName: string
}

type Heading = Section | 'companion' | 'group' | 'about'

const HEADINGS: Record<Heading, string[]> = {
  commander: ['commander', 'commanders', 'kommandeur', 'oathbreaker', 'signature spell', 'signature spells'],
  main: ['deck', 'main', 'mainboard', 'main deck', 'maindeck', 'hauptdeck'],
  side: ['sideboard', 'side', 'sb'],
  maybe: ['maybeboard', 'maybe', 'considering', 'vielleicht'],
  companion: ['companion', 'gefährte'],
  about: ['about'],
  group: [
    ...['creature', 'creatures', 'planeswalker', 'planeswalkers', 'instant', 'instants', 'sorcery', 'sorceries'],
    ...['artifact', 'artifacts', 'enchantment', 'enchantments', 'battle', 'battles', 'land', 'lands', 'spells'],
    ...['kreaturen', 'spontanzauber', 'hexereien', 'artefakte', 'verzauberungen', 'länder'],
  ],
}
const HEADING_BY_NAME = new Map(
  Object.entries(HEADINGS).flatMap(([heading, names]) => names.map((name) => [name, heading as Heading] as const)),
)
const MAX_SIDEBOARD = 15

/** Reads lists from Arena, Moxfield, MTGO (text and .dek), Archidekt, Deckstats, MTGGoldfish and plain text. */
export function parseDeckText(text: string): { name: string | null; lines: DeckLine[] } {
  const blocks: DeckLine[][] = [[]]
  const companions: DeckLine[] = []
  let deckName: string | null = null
  let section: Section | 'companion' = 'main'
  let sectionIsUsed = false
  let afterAbout = false
  let hasHeadings = false

  for (const [index, raw] of text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .entries()) {
    const content = raw.trim()
    if (!content) {
      if (blocks.at(-1)?.length) blocks.push([])
      if (sectionIsUsed && (section === 'commander' || section === 'companion')) section = 'main'
      continue
    }
    const wasAfterAbout = afterAbout
    afterAbout = false

    const heading = readHeading(content)
    if (heading) {
      hasHeadings = true
      if (heading === 'about') afterAbout = true
      else if (heading !== 'group') {
        section = heading
        sectionIsUsed = false
      }
      continue
    }
    if (wasAfterAbout && content.startsWith('Name ')) {
      deckName = content.slice('Name '.length).trim()
      continue
    }
    if (content.startsWith('<')) {
      hasHeadings = true
      const card = readMtgoXml(content)
      if (card) blocks.at(-1)?.push({ ...card, line: index + 1, text: content })
      continue
    }
    if (content.startsWith('//') || content.startsWith('#')) continue

    const [, sideboardMark, entry = ''] = content.match(/^(SB:\s*)?(.*)$/i) ?? []
    if (sideboardMark) hasHeadings = true
    const { ownSection, ...card } = readEntry(entry.replace(/\s/g, ' '))
    const isCompanion = section === 'companion' && !sideboardMark && !ownSection
    const line: DeckLine = {
      ...card,
      line: index + 1,
      text: content,
      section: ownSection ?? (sideboardMark || section === 'companion' ? 'side' : section),
    }
    sectionIsUsed = true
    if (isCompanion) companions.push(line)
    else blocks.at(-1)?.push(line)
  }

  if (!hasHeadings) splitAtBlankLine(blocks)
  const lines = blocks.flat()
  // Arena lists a companion twice, under its own heading and in the sideboard.
  const extra = companions.filter(({ name }) => !lines.some((line) => line.section === 'side' && line.name === name))
  return { name: deckName, lines: [...lines, ...extra].sort((a, b) => a.line - b.line) }
}

function readHeading(content: string): Heading | undefined {
  const name = content
    .replace(/^(\/\/|#+)\s*/, '')
    .replace(/\s*[:([]*\s*\d*\s*(cards|karten)?\s*[)\]]*\s*:?$/i, '')
    .toLowerCase()
  return HEADING_BY_NAME.get(name)
}

/** MTGO separates the sideboard, or the commander, only by a blank line. */
function splitAtBlankLine(blocks: DeckLine[][]): void {
  const [main, rest, ...others] = blocks.filter((block) => block.length)
  if (!main || !rest || others.length) return
  const [size, restSize] = [main, rest].map((block) => block.reduce((sum, { quantity }) => sum + quantity, 0))
  if (size === undefined || restSize === undefined) return
  const isCommander = size + restSize === 100 && restSize <= 2
  if (!isCommander && (size < 60 || restSize > MAX_SIDEBOARD)) return
  for (const line of rest) line.section = isCommander ? 'commander' : 'side'
}

type Entry = Pick<DeckLine, 'quantity' | 'name' | 'setCode' | 'collectorNumber' | 'fullName'>

function readMtgoXml(content: string): (Entry & { section: Section }) | null {
  const attribute = (key: string) => content.match(new RegExp(`\\b${key}="([^"]*)"`))?.[1]
  const escaped = attribute('Name')
  if (!content.startsWith('<Cards') || !escaped) return null
  const name = escaped.replaceAll('&apos;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&')
  return {
    section: attribute('Sideboard') === 'true' ? 'side' : 'main',
    quantity: Number(attribute('Quantity') ?? 1),
    name,
    fullName: name,
    setCode: null,
    collectorNumber: null,
  }
}

function readEntry(entry: string): Entry & { ownSection: Section | null } {
  // "1 X (UST) 137" is one copy of the card X.
  const [, amount, counted] = entry.match(/^(\d{1,3})(?:\s*[x×](?=\s+[^\s(]))?\s+(.+)$/i) ?? []
  const fullName = counted ?? entry
  const withoutTags = fullName
    .replace(/\s\^[^^]*\^\s*$/, '')
    .replace(/\s#.*$/, '')
    .replace(/\s\*\w+\*/g, '')
    .trim()
  const printed = withoutTags
    .replace(/\s\[(?![A-Z0-9]{3,6}\])[^\]]*\]$/, '')
    .replace(/\s\((foil|etched|f|e)\)/gi, '')
    .trim()
  return {
    quantity: amount === undefined ? 1 : Number(amount),
    fullName: withoutTags,
    ownSection: readOwnSection(fullName),
    ...readPrinting(printed),
  }
}

function readOwnSection(entry: string): Section | null {
  if (/\*CMDR\*|#.*!Commander|\[Commander\b/i.test(entry)) return 'commander'
  if (/\[Maybeboard\b/i.test(entry)) return 'maybe'
  return /\[Sideboard\b/i.test(entry) ? 'side' : null
}

function readPrinting(entry: string): Pick<DeckLine, 'name' | 'setCode' | 'collectorNumber'> {
  const match =
    entry.match(/^(?<name>.+?)\s+\((?<set>\w{3,6})\)(?:\s+(?<number>\S+))?$/) ??
    entry.match(/^\[(?<set>\w{3,6})(?:#(?<number>[^\]]+))?\]\s+(?<name>.+)$/) ??
    entry.match(/^(?<name>.+?)\s+(?:<(?<number>[^>]*)>\s+)?\[(?<set>[A-Z0-9]{3,6})\]$/)
  const { name = entry, set, number } = match?.groups ?? {}
  return { name, setCode: set?.toLowerCase() ?? null, collectorNumber: number ?? null }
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

/** Written so that Arena, Moxfield and the import above can read it. Shops often want it without printings. */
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
