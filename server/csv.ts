import type { DatabaseSync } from 'node:sqlite'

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

export function parseCsv(text: string): { line: number; cells: string[] }[] {
  const withoutMark = text.replace(/^\uFEFF/, '')
  const content = withoutMark.replace(/^"?sep=.*\r?\n/i, '')
  const header = content.slice(0, content.search(/\r?\n|$/))
  const separator = [';', '\t'].find((candidate) => header.split(candidate).length > header.split(',').length) ?? ','

  const rows: { line: number; cells: string[] }[] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = content === withoutMark ? 1 : 2
  let startLine = line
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
