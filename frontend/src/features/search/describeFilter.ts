import { CARD_TYPE_LABEL, FORMAT_LABEL, RARITY_LABEL } from '../../format.ts'
import type { SetInfo } from '../../shared/api.ts'
import { MANA, type Mana } from '../../shared/decks.ts'
import { type Operator, parseColors, parseFormat, parseRarities, parseSets, type Term } from '../../shared/query.ts'
import { MAIN_TYPES } from './filters.ts'
import { t } from './messages.ts'

type FilterLabel = {
  text: string
  /** Shown as mana symbols behind the text. */
  mana: Mana[]
}

const SIGN: Record<Operator, string> = { ':': '=', '=': '=', '<': '<', '>': '>', '<=': '≤', '>=': '≥' }

/** What one part of the search means, in the words of the filters. */
export function describeFilter(term: Term, sets: SetInfo[] = []): FilterLabel {
  const { kind, negated, value } = term
  if (kind === 'is') return { text: negated ? t.missing : t.owned, mana: [] }
  if (kind === 'collection' && negated) return { text: t.notInCollection(value), mana: [] }
  const text = describe(term, sets)
  return {
    text: negated ? t.without(text) : text,
    mana: kind === 'color' || kind === 'identity' ? readMana(value) : [],
  }
}

function describe({ kind, operator, value }: Term, sets: SetInfo[]): string {
  switch (kind) {
    case 'type':
      return value.split(',').map(describeType).join(t.or)
    case 'text':
      return t.withText(value)
    case 'color':
      if (operator === '=') return t.exactly
      return operator === ':' || operator === '>=' ? t.color : `${t.color} ${SIGN[operator]}`
    case 'identity':
      return operator === ':' || operator === '<=' ? t.commander : `${t.commander} ${SIGN[operator]}`
    case 'mv':
      return `${t.manaValue} ${SIGN[operator]} ${value}`
    case 'rarity':
      return (parseRarities(value) ?? []).map((rarity) => RARITY_LABEL[rarity]).join(t.or)
    case 'set':
      return parseSets(value)
        .map((set) => sets.find(({ code }) => code === set.toLowerCase())?.name ?? `${t.set} ${set}`)
        .join(t.or)
    case 'format': {
      const format = parseFormat(value)
      return `${t.legalIn} ${format ? FORMAT_LABEL[format] : value}`
    }
    case 'include':
      return t.extras
    case 'owned':
      return `${t.owned} ${SIGN[operator]} ${value}`
    case 'tag':
      return `${t.tag} ${value}`
    case 'collection':
      return t.inCollection(value)
    default:
      return value
  }
}

function describeType(value: string): string {
  const type = MAIN_TYPES.find((type) => type === value.toLowerCase())
  return type ? CARD_TYPE_LABEL[type] : `${t.type} ${value}`
}

function readMana(value: string): Mana[] {
  const letters = parseColors(value) || 'C'
  return MANA.filter((mana) => letters.includes(mana))
}
