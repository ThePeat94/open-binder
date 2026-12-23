import type { DatabaseSync } from 'node:sqlite'
import {
  CONDITIONS,
  type Condition,
  type CsvImportResult,
  FINISHES,
  type Finish,
  LANGUAGES,
  type Language,
} from '../shared/collections.ts'
import { insertEntry } from './collections.ts'
import { transaction } from './db.ts'
import { UserError } from './errors.ts'
import { normalizeName } from './scryfall.ts'

const MAX_QUANTITY = 9999
const EXPORT_COLUMNS = [
  'Quantity',
  'Name',
  'Set code',
  'Collector number',
  'Foil',
  'Language',
  'Condition',
  'Scryfall ID',
] as const

/** Column names used by ManaBox, Moxfield, Archidekt, Deckbox, Dragon Shield and our own export. */
const COLUMNS = {
  quantity: ['quantity', 'count', 'qty', 'amount', 'anzahl'],
  name: ['name', 'card name', 'card', 'karte'],
  set: ['set code', 'edition code', 'set', 'edition'],
  number: ['collector number', 'card number', 'number', 'collector_number'],
  finish: ['foil', 'finish', 'printing', 'variant'],
  language: ['language', 'lang', 'sprache'],
  condition: ['condition', 'zustand'],
  scryfallId: ['scryfall id', 'scryfall_id', 'scryfallid'],
}
type Column = keyof typeof COLUMNS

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
  'chinese simplified': 'zhs',
  'simplified chinese': 'zhs',
  'chinese traditional': 'zht',
  'traditional chinese': 'zht',
  jp: 'ja',
  kr: 'ko',
  cs: 'zhs',
  ct: 'zht',
}

const CONDITION_NAMES: Record<string, Condition> = {
  m: 'mint',
  mt: 'mint',
  nm: 'near_mint',
  'near mint or better': 'near_mint',
  'good (lightly played)': 'light_played',
  lp: 'light_played',
  'lightly played': 'light_played',
  'slightly played': 'light_played',
  sp: 'light_played',
  ex: 'excellent',
  gd: 'good',
  mp: 'played',
  'moderately played': 'played',
  pl: 'played',
  hp: 'poor',
  'heavily played': 'poor',
  damaged: 'poor',
  d: 'poor',
  po: 'poor',
}

export function parseCsv(text: string): { line: number; cells: string[] }[] {
  const content = text.replace(/^\uFEFF/, '').replace(/^"?sep=.*\r?\n/i, '')
  const header = content.slice(0, content.search(/\r?\n|$/))
  const separator = [';', '\t'].find((candidate) => header.split(candidate).length > header.split(',').length) ?? ','

  const rows: { line: number; cells: string[] }[] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let startLine = 1
  const endRow = () => {
    cells.push(cell)
    if (cells.some((value) => value.trim())) rows.push({ line: startLine, cells: cells.map((value) => value.trim()) })
    cells = []
    cell = ''
  }
  for (let index = 0; index < content.length; index++) {
    const char = content[index] as string
    if (char === '\n') line++
    if (quoted) {
      if (char !== '"') cell += char
      else if (content[index + 1] === '"') {
        cell += '"'
        index++
      } else quoted = false
    } else if (char === '"') quoted = true
    else if (char === separator) {
      cells.push(cell)
      cell = ''
    } else if (char === '\n') {
      endRow()
      startLine = line
    } else if (char !== '\r') cell += char
  }
  endRow()
  return rows
}

export function importCsv(db: DatabaseSync, collectionId: number, text: string): CsvImportResult {
  const [header, ...rows] = parseCsv(text)
  const columns = findColumns(header?.cells ?? [])
  if (columns.name === undefined && columns.scryfallId === undefined) {
    throw new UserError('In der Datei fehlt eine Spalte „Name“ oder „Scryfall ID“ in der ersten Zeile.')
  }
  const findCard = cardFinder(db)
  const result: CsvImportResult = { added: 0, problems: [] }

  transaction(db, () => {
    for (const { line, cells } of rows) {
      const value = (column: Column) => (columns[column] === undefined ? '' : (cells[columns[column]] ?? ''))
      const fail = (message: string) =>
        result.problems.push({ line, text: value('name') || value('scryfallId') || cells.join(', '), message })

      const quantity = value('quantity') === '' ? 1 : Number(value('quantity'))
      if (quantity === 0) continue
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
        fail(`„${value('quantity')}“ ist keine gültige Anzahl.`)
        continue
      }
      const card = findCard({
        scryfallId: value('scryfallId'),
        name: value('name'),
        set: value('set'),
        number: value('number'),
      })
      if ('message' in card) {
        fail(card.message)
        continue
      }
      insertEntry(db, {
        collectionId,
        cardId: card.id,
        quantity,
        finish: readFinish(value('finish'), card.finishes),
        language: readLanguage(value('language')),
        condition: readCondition(value('condition')),
      })
      result.added += quantity
    }
  })
  return result
}

function findColumns(header: string[]): Partial<Record<Column, number>> {
  const names = header.map((name) => name.toLowerCase())
  const found: Partial<Record<Column, number>> = {}
  for (const [column, aliases] of Object.entries(COLUMNS) as [Column, string[]][]) {
    const alias = aliases.find((candidate) => names.includes(candidate))
    if (alias) found[column] = names.indexOf(alias)
  }
  return found
}

type Wanted = { scryfallId: string; name: string; set: string; number: string }
type Found = { id: string; finishes: string } | { message: string }

function cardFinder(db: DatabaseSync): (wanted: Wanted) => Found {
  const byId = db.prepare('SELECT id, finishes FROM cards WHERE id = ?')
  const byNumber = db.prepare(
    'SELECT id, finishes, search_name FROM cards WHERE set_code = ? AND collector_number = ? COLLATE NOCASE',
  )
  const names = new Map<string, string>()
  for (const { oracle_id, search_name } of db
    .prepare('SELECT oracle_id, name AS search_name FROM cards GROUP BY oracle_id ORDER BY is_extra DESC')
    .all() as { oracle_id: string; search_name: string }[]) {
    names.set(normalizeName(search_name.split(' // ')[0] as string), oracle_id)
    names.set(normalizeName(search_name), oracle_id)
  }
  const byOracleId = db.prepare(
    `SELECT id, finishes FROM cards
     WHERE oracle_id = ? AND (? = '' OR set_code = ? COLLATE NOCASE OR set_name = ? COLLATE NOCASE)
     ORDER BY preference DESC LIMIT 1`,
  )

  return ({ scryfallId, name, set, number }) => {
    const exact = scryfallId ? byId.get(scryfallId.toLowerCase()) : undefined
    if (exact) return exact as Found
    const numbered = set && number ? byNumber.get(set.toLowerCase(), number) : undefined
    const wantedName = normalizeName(name)
    if (numbered && (!name || (numbered.search_name as string).startsWith(wantedName))) return numbered as Found
    const oracleId = names.get(wantedName)
    if (!oracleId) return { message: 'Diese Karte ist nicht in der Datenbank.' }
    const printing = byOracleId.get(oracleId, set, set, set)
    return (printing as Found | undefined) ?? { message: `Diese Karte gibt es nicht im Set „${set}“.` }
  }
}

function readFinish(value: string, available: string): Finish {
  const text = value.toLowerCase()
  const wanted = text.includes('etched')
    ? 'etched'
    : ['foil', 'true', 'yes', '1', 'ja'].includes(text)
      ? 'foil'
      : 'nonfoil'
  if (available.split(',').includes(wanted)) return wanted
  return FINISHES.find((finish) => available.split(',').includes(finish)) ?? wanted
}

function readLanguage(value: string): Language {
  const text = value.toLowerCase()
  return LANGUAGES.find((language) => language === text) ?? LANGUAGE_NAMES[text] ?? 'en'
}

function readCondition(value: string): Condition {
  const text = value.toLowerCase().replaceAll('_', ' ')
  return CONDITIONS.find((condition) => condition.replaceAll('_', ' ') === text) ?? CONDITION_NAMES[text] ?? 'near_mint'
}

export function exportCsv(db: DatabaseSync, collectionId?: number): string {
  const rows = db
    .prepare(
      `SELECT quantity, name, upper(set_code) AS set_code, collector_number,
              CASE finish WHEN 'nonfoil' THEN '' ELSE finish END AS finish, language, condition, card_id
       FROM entries JOIN cards ON cards.id = card_id
       WHERE ? IS NULL OR collection_id = ? ORDER BY search_name, set_code, entries.id`,
    )
    .all(collectionId ?? null, collectionId ?? null)
  const lines = rows.map((row) => Object.values(row).map(toCell).join(','))
  return `${[EXPORT_COLUMNS.join(','), ...lines].join('\r\n')}\r\n`
}

const toCell = (value: unknown) => {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}
