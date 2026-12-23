import { type Operator, parseColors, parseFormat, parseQuery, parseRarities, type Term } from '../shared/query.ts'
import { colorMask, normalizeName } from './scryfall.ts'

type Condition = { sql: string; params: (string | number)[] }

const contains = (value: string) => `%${value.replace(/[\\%_]/g, '\\$&')}%`

export function toCondition(query: string): Condition {
  const terms = parseQuery(query).filter((term) => !term.problem)
  const conditions = terms.map(convertTerm).filter((condition) => condition !== null)
  if (!terms.some((term) => term.kind === 'include')) conditions.push({ sql: 'is_extra = 0', params: [] })
  return {
    sql: conditions.map(({ sql }) => sql).join(' AND ') || '1',
    params: conditions.flatMap(({ params }) => params),
  }
}

function convertTerm(term: Term): Condition | null {
  const condition = positiveCondition(term)
  if (!condition || !term.negated) return condition
  return { sql: `NOT ${condition.sql}`, params: condition.params }
}

function positiveCondition({ kind, operator, value }: Term): Condition | null {
  switch (kind) {
    case 'name': {
      const name = normalizeName(value)
      return name ? { sql: '(search_name LIKE ?)', params: [`%${name}%`] } : null
    }
    case 'type':
      return allWords('type_line', value)
    case 'text':
      return { sql: `(oracle_text LIKE ? ESCAPE '\\')`, params: [contains(value)] }
    case 'color':
      return compareColors('colors', operator === ':' ? '>=' : operator, value)
    case 'identity':
      return compareColors('color_identity', operator === ':' ? '<=' : operator, value)
    case 'mv':
      return { sql: `(cmc ${operator === ':' ? '=' : operator} ?)`, params: [Number(value)] }
    case 'rarity': {
      const rarities = parseRarities(value) ?? []
      return { sql: `(rarity IN (${rarities.map(() => '?').join(', ')}))`, params: rarities }
    }
    case 'set':
      return { sql: `(set_code = ? OR set_name LIKE ? ESCAPE '\\')`, params: [value.toLowerCase(), contains(value)] }
    case 'format':
      return {
        sql: `(json_extract(legalities, ?) IN ('legal', 'restricted'))`,
        params: [`$.${parseFormat(value)}`],
      }
    default:
      return null
  }
}

function allWords(column: string, value: string): Condition | null {
  const words = value.split(/\s+/).filter(Boolean)
  if (!words.length) return null
  return {
    sql: `(${words.map(() => `${column} LIKE ? ESCAPE '\\'`).join(' AND ')})`,
    params: words.map(contains),
  }
}

function compareColors(column: string, operator: Operator, value: string): Condition {
  const mask = colorMask(parseColors(value) ?? '')
  if (mask === 0) return { sql: `(${column} = 0)`, params: [] }
  switch (operator) {
    case '>=':
      return { sql: `(${column} & ? = ?)`, params: [mask, mask] }
    case '>':
      return { sql: `(${column} & ? = ? AND ${column} != ?)`, params: [mask, mask, mask] }
    case '<=':
      return { sql: `(${column} & ~? = 0)`, params: [mask] }
    case '<':
      return { sql: `(${column} & ~? = 0 AND ${column} != ?)`, params: [mask, mask] }
    default:
      return { sql: `(${column} = ?)`, params: [mask] }
  }
}
