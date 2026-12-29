import { Fragment } from 'react'

const SPECIAL: Record<string, string> = {
  t: 'tap',
  q: 'untap',
  a: 'acorn',
  pw: 'planeswalker',
  '∞': 'infinity',
  '½': 'half',
}
const KNOWN = /^(\d+|[wubrgcxyzse]|[wubrg2c][wubrg]p?|[wubrg]p|tap|untap|acorn|chaos|planeswalker|infinity|half)$/

export function ManaSymbol({ symbol }: { symbol: string }) {
  const code = symbol.toLowerCase().replaceAll('/', '')
  const name = SPECIAL[code] ?? code
  if (!KNOWN.test(name)) return <span>{`{${symbol}}`}</span>
  return <i className={`ms ms-cost ms-${name}`} role="img" aria-label={symbol} />
}

/** Renders text and replaces {R}, {2/W} or {T} with mana symbols. */
export function ManaText({ text }: { text: string }) {
  return text.split(/(\{[^}]+\})/).map((part, index) => {
    const key = `${index}-${part}`
    return part.startsWith('{') ? (
      <ManaSymbol key={key} symbol={part.slice(1, -1)} />
    ) : (
      <Fragment key={key}>{part}</Fragment>
    )
  })
}
