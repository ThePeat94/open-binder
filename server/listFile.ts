import { CONDITIONS, type Condition, type Finish, LANGUAGES, type Language } from '../shared/collections.ts'
import { parseDeckText } from '../shared/deckText.ts'
import { parseCsv } from './csv.ts'

export type ListRow = {
  line: number
  text: string
  /** NaN when the file has something else than a number there. */
  quantity: number
  name: string
  fullName?: string
  set: string
  setName: string
  number: string
  scryfallId: string
  finish: Finish
  language: Language
  condition: Condition
  folder: string
  /** What the app calls the folder: binder, list, deck … */
  kind: string
  isProxy: boolean
}
export type ListFile = { source: string | null; rows: ListRow[] }

/** Column names of the apps in SOURCES and of our own export, in lower case and with blanks for underscores. */
const COLUMNS = {
  quantity: ['quantity', 'count', 'qty', 'amount', 'anzahl'],
  name: ['name', 'card name', 'card', 'karte'],
  set: ['set code', 'edition code', 'setcode', 'set id', 'set', 'edition'],
  setName: ['set name', 'edition name', 'setname', 'set', 'edition'],
  number: ['collector number', 'card number', 'number'],
  finish: ['foil', 'finish', 'is foil', 'printing', 'extras', 'variant'],
  language: ['language', 'lang', 'sprache'],
  condition: ['condition', 'zustand'],
  scryfallId: ['scryfall id', 'scryfallid'],
  folder: ['binder name', 'folder name', 'list name', 'binder', 'folder', 'ordner'],
  kind: ['binder type', 'list type'],
  proxy: ['proxy'],
}
type Column = keyof typeof COLUMNS

/** Columns that only this app writes. The first match counts. */
const SOURCES: [string, string[]][] = [
  ['ManaBox', ['manabox id']],
  ['ManaBox', ['binder type']],
  ['Sorted', ['list type', 'list name']],
  ['Dragon Shield', ['folder name', 'trade quantity']],
  ['Deckbox', ['tradelist count', 'printing note']],
  ['Moxfield', ['tradelist count', 'last modified']],
  ['Archidekt', ['edition code', 'finish']],
  ['Helvault', ['extras', 'oracle id']],
  ['Deckstats', ['card name', 'is foil']],
  ['MTGGoldfish', ['card', 'set id', 'variation']],
  ['TCGplayer', ['simple name', 'printing']],
  ['TopDecked', ['setcode', 'collector number']],
]

const LANGUAGE_NAMES: Record<string, Language> = {
  english: 'en',
  german: 'de',
  french: 'fr',
  italian: 'it',
  spanish: 'es',
  portuguese: 'pt',
  japanese: 'ja',
  korean: 'ko',
  russian: 'ru',
  chinese: 'zhs',
  'chinese simplified': 'zhs',
  'simplified chinese': 'zhs',
  'chinese traditional': 'zht',
  'traditional chinese': 'zht',
  sp: 'es',
  jp: 'ja',
  kr: 'ko',
  cs: 'zhs',
  cn: 'zhs',
  'zh cn': 'zhs',
  ct: 'zht',
  tw: 'zht',
  'zh tw': 'zht',
}

/** Written without blanks, because some apps leave them out. */
const CONDITION_NAMES: Record<string, Condition> = {
  m: 'mint',
  mt: 'mint',
  nm: 'near_mint',
  nearmintorbetter: 'near_mint',
  'good(lightlyplayed)': 'light_played',
  lp: 'light_played',
  lightlyplayed: 'light_played',
  slightlyplayed: 'light_played',
  sp: 'light_played',
  ex: 'excellent',
  gd: 'good',
  mp: 'played',
  moderatelyplayed: 'played',
  pl: 'played',
  hp: 'poor',
  heavilyplayed: 'poor',
  damaged: 'poor',
  d: 'poor',
  po: 'poor',
}

/** Reads the CSV files of many apps by the names of their columns, and everything else as one card per line. */
export function readListFile(text: string): ListFile {
  const [header, ...rows] = parseCsv(text)
  const names = (header?.cells ?? []).map((name) => name.toLowerCase().replaceAll('_', ' '))
  const columns = findColumns(names)
  if (columns.name === undefined && columns.scryfallId === undefined) return { source: null, rows: readLines(text) }
  const source = SOURCES.find(([, wanted]) => wanted.every((name) => names.includes(name)))
  return { source: source?.[0] ?? null, rows: rows.map((row) => readRow(row, columns)) }
}

function findColumns(names: string[]): Partial<Record<Column, number>> {
  const found: Partial<Record<Column, number>> = {}
  for (const [column, aliases] of Object.entries(COLUMNS) as [Column, string[]][]) {
    const alias = aliases.find((candidate) => names.includes(candidate))
    if (alias) found[column] = names.indexOf(alias)
  }
  return found
}

function readRow(
  { line, cells }: { line: number; cells: string[] },
  columns: Partial<Record<Column, number>>,
): ListRow {
  const value = (column: Column) => (columns[column] === undefined ? '' : (cells[columns[column]] ?? ''))
  return {
    line,
    text: value('name') || value('scryfallId') || cells.filter(Boolean).join(', '),
    quantity: value('quantity') === '' ? 1 : Number(value('quantity').replace(/\s*x$/i, '')),
    name: value('name'),
    set: value('set'),
    setName: value('setName'),
    number: value('number'),
    scryfallId: value('scryfallId'),
    finish: readFinish(value('finish')),
    language: readLanguage(value('language')),
    condition: readCondition(value('condition')),
    folder: value('folder'),
    kind: value('kind').toLowerCase(),
    isProxy: isYes(value('proxy')),
  }
}

const readLines = (text: string): ListRow[] =>
  parseDeckText(text).lines.map(({ line, text: content, quantity, name, fullName, setCode, collectorNumber }) => ({
    line,
    text: content,
    quantity,
    name,
    fullName,
    set: setCode ?? '',
    setName: '',
    number: collectorNumber ?? '',
    scryfallId: '',
    finish: readFinish(content.match(/\*(f|e)\*|\((foil|etched|f|e)\)/i)?.[0].replace(/\W/g, '') ?? ''),
    language: 'en',
    condition: 'near_mint',
    folder: '',
    kind: '',
    isProxy: false,
  }))

const isYes = (value: string) => ['true', 'yes', '1', 'ja'].includes(value.toLowerCase())

/** Foils have many names, like "Surge Foil", but only one price. */
function readFinish(value: string): Finish {
  const text = value.toLowerCase()
  if (text.includes('etched') || text === 'e') return 'etched'
  if (/non-?\s?foil/.test(text)) return 'nonfoil'
  return text.includes('foil') || text === 'f' || isYes(text) ? 'foil' : 'nonfoil'
}

function readLanguage(value: string): Language {
  const text = value.toLowerCase().replaceAll('_', ' ')
  return LANGUAGES.find((language) => language === text) ?? LANGUAGE_NAMES[text] ?? 'en'
}

function readCondition(value: string): Condition {
  const text = value.toLowerCase().replace(/[\s_]/g, '')
  return CONDITIONS.find((condition) => condition.replace('_', '') === text) ?? CONDITION_NAMES[text] ?? 'near_mint'
}
