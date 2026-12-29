import { UNSORTED, UNSORTED_NAME } from '../shared/collections.ts'
import { type Operator, parseColors, parseFormat, parseQuery, parseRarities, type Term } from '../shared/query.ts'
import { colorMask, normalizeName } from './scryfall.ts'

type Condition = { sql: string; params: (string | number)[] }

const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&')
const contains = (value: string) => `%${escapeLike(value)}%`

/** `prints` decides whether owning counts for the exact printing or for the card in any printing. */
export function toCondition(query: string, prints = false): Condition {
  const terms = parseQuery(query).filter((term) => !term.problem)
  const conditions = terms.map((term) => convertTerm(term, prints)).filter((condition) => condition !== null)
  if (!terms.some((term) => term.kind === 'include')) conditions.push({ sql: 'is_extra = 0', params: [] })
  return {
    sql: conditions.map(({ sql }) => sql).join(' AND ') || '1',
    params: conditions.flatMap(({ params }) => params),
  }
}

function convertTerm(term: Term, prints: boolean): Condition | null {
  const condition = positiveCondition(term, prints)
  if (!condition || !term.negated) return condition
  return { sql: `NOT ${condition.sql}`, params: condition.params }
}

function positiveCondition({ kind, operator, value }: Term, prints: boolean): Condition | null {
  switch (kind) {
    case 'name': {
      const name = normalizeName(value)
      return name ? { sql: '(search_name LIKE ? OR search_flavor LIKE ?)', params: [`%${name}%`, `%${name}%`] } : null
    }
    case 'type': {
      const types = value.split(',').flatMap((words) => allWords('type_line', words) ?? [])
      if (!types.length) return null
      return { sql: `(${types.map(({ sql }) => sql).join(' OR ')})`, params: types.flatMap(({ params }) => params) }
    }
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
      if (operator === '=') return { sql: '(set_code = ?)', params: [value.toLowerCase()] }
      return { sql: `(set_code = ? OR set_name LIKE ? ESCAPE '\\')`, params: [value.toLowerCase(), contains(value)] }
    case 'format':
      return {
        sql: `(json_extract(legalities, ?) IN ('legal', 'restricted'))`,
        params: [`$.${parseFormat(value)}`],
      }
    case 'is':
      return ownedCondition('>=', 1, prints)
    case 'owned':
      return ownedCondition(operator === ':' ? '=' : operator, Number(value), prints)
    case 'tag':
      return {
        sql: '(oracle_id IN (SELECT oracle_id FROM card_tags JOIN tags ON tags.id = tag_id WHERE tags.name = ?))',
        params: [value],
      }
    case 'collection':
      return {
        sql: `(cards.id IN (SELECT card_id FROM entries JOIN collections ON collections.id = collection_id
               WHERE iif(collection_id = ${UNSORTED}, '${Object.values(UNSORTED_NAME).join(' / ')}', collections.name)
                 LIKE ? ESCAPE '\\'))`,
        params: [operator === '=' ? escapeLike(value) : contains(value)],
      }
    default:
      return null
  }
}

const COMPARE: Record<Exclude<Operator, ':'>, (a: number, b: number) => boolean> = {
  '=': (a, b) => a === b,
  '<': (a, b) => a < b,
  '>': (a, b) => a > b,
  '<=': (a, b) => a <= b,
  '>=': (a, b) => a >= b,
}

function ownedCondition(operator: Exclude<Operator, ':'>, count: number, prints: boolean): Condition {
  const [column, key, view] = prints
    ? ['cards.id', 'card_id', 'owned_prints']
    : ['cards.oracle_id', 'oracle_id', 'owned_cards']
  const sql = COMPARE[operator](0, count)
    ? `(${column} NOT IN (SELECT ${key} FROM ${view} WHERE NOT quantity ${operator} ?))`
    : `(${column} IN (SELECT ${key} FROM ${view} WHERE quantity ${operator} ?))`
  return { sql, params: [count] }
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
